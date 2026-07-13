import { useEffect, useMemo, useState } from 'react'
import {
  AlarmClock,
  ArrowLeft,
  Bot,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  CirclePause,
  Clock3,
  Edit3,
  FileClock,
  History,
  Layers3,
  LoaderCircle,
  Menu,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react'
import {
  calculateNextRun,
  createMockResult,
  defaultSchedule,
  formatDateTime,
  formatHistoryTime,
  loadStoredList,
  modelOptions,
  relativeFuture,
  RUNS_STORAGE_KEY,
  saveStoredList,
  scheduleSummary,
  seedRuns,
  seedTasks,
  skillOptions,
  taskModeOptions,
  TASKS_STORAGE_KEY,
  triggerLabel,
  type AutomationRun,
  type AutomationSchedule,
  type AutomationTask,
  type RunStatus,
  type TaskMode,
  withDefaultTaskMode,
} from './mockAutomation'
import './mobileAutomation.css'

type ActiveTab = 'tasks' | 'runs'
type Screen = 'home' | 'form' | 'detail'
type Toast = { id: number; message: string }
type ConfirmState =
  | { type: 'pause-task'; task: AutomationTask }
  | { type: 'delete-task'; task: AutomationTask }
  | { type: 'cancel-run'; run: AutomationRun }
  | { type: 'delete-run'; run: AutomationRun }

const statusMeta: Record<RunStatus, { label: string; className: string }> = {
  queued: { label: '排队中', className: 'is-queued' },
  running: { label: '执行中', className: 'is-running' },
  success: { label: '成功', className: 'is-success' },
  failed: { label: '失败', className: 'is-failed' },
  cancelled: { label: '已取消', className: 'is-cancelled' },
}

const createDraft = (): AutomationTask => ({
  id: '',
  name: '',
  prompt: '',
  status: 'active',
  schedule: { ...defaultSchedule },
  model: modelOptions[0],
  taskMode: taskModeOptions[0],
  skills: [],
  nextRunAt: null,
  updatedAt: new Date().toISOString(),
})

function sortTasks(items: AutomationTask[]) {
  return [...items].sort((a, b) => {
    if (a.status === 'active' && b.status === 'active') return (a.nextRunAt ?? '').localeCompare(b.nextRunAt ?? '') || b.id.localeCompare(a.id)
    if (a.status === 'paused' && b.status === 'paused') return b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id)
    return a.status.localeCompare(b.status)
  })
}

function MobileAutomationApp() {
  const [tasks, setTasks] = useState<AutomationTask[]>(() => loadStoredList(TASKS_STORAGE_KEY, seedTasks).map(withDefaultTaskMode))
  const [runs, setRuns] = useState<AutomationRun[]>(() => loadStoredList(RUNS_STORAGE_KEY, seedRuns).map(withDefaultTaskMode))
  const [screen, setScreen] = useState<Screen>('home')
  const [activeTab, setActiveTab] = useState<ActiveTab>('tasks')
  const [query, setQuery] = useState('')
  const [runQuery, setRunQuery] = useState('')
  const [editingTask, setEditingTask] = useState<AutomationTask | null>(null)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => saveStoredList(TASKS_STORAGE_KEY, tasks), [tasks])
  useEffect(() => saveStoredList(RUNS_STORAGE_KEY, runs), [runs])

  const selectedRun = useMemo(() => runs.find((run) => run.id === selectedRunId) ?? null, [runs, selectedRunId])

  useEffect(() => {
    if (screen === 'detail' && selectedRunId && !runs.some((run) => run.id === selectedRunId)) {
      setSelectedRunId(null)
      setScreen('home')
    }
  }, [runs, screen, selectedRunId])

  const toast = (message: string) => {
    const id = Date.now()
    setToasts((items) => [...items, { id, message }])
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 3000)
  }

  const visibleTasks = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return sortTasks(tasks.filter((task) => (task.status === 'active' || task.status === 'paused') && (!keyword || task.name.toLowerCase().includes(keyword))))
  }, [query, tasks])

  const visibleRuns = useMemo(() => {
    const keyword = runQuery.trim().toLowerCase()
    return runs.filter((run) => !keyword || run.taskName.toLowerCase().includes(keyword) || run.id.toLowerCase().includes(keyword))
  }, [runQuery, runs])

  const openCreate = () => {
    setEditingTask(null)
    setScreen('form')
  }

  const openEdit = (task: AutomationTask) => {
    setEditingTask(task)
    setScreen('form')
  }

  const saveTask = (draft: AutomationTask) => {
    const isNew = !draft.id
    const now = new Date().toISOString()
    const saved: AutomationTask = {
      ...draft,
      id: draft.id || `task-${Date.now()}`,
      nextRunAt: draft.status === 'paused' ? null : calculateNextRun(draft.schedule),
      updatedAt: now,
    }
    setTasks((items) => (isNew ? [saved, ...items] : items.map((task) => (task.id === saved.id ? saved : task))))
    setScreen('home')
    setActiveTab('tasks')
    setEditingTask(null)
    toast(isNew ? '自动化任务已创建' : '自动化任务已更新')
  }

  const updateTask = (id: string, updater: (task: AutomationTask) => AutomationTask) => {
    setTasks((items) => items.map((task) => (task.id === id ? updater(task) : task)))
  }

  const runTask = (task: AutomationTask, trigger: AutomationRun['trigger'] = 'manual') => {
    const hasActiveRun = runs.some((run) => run.taskId === task.id && (run.status === 'queued' || run.status === 'running'))
    if (hasActiveRun) {
      toast('该任务已有运行实例正在执行')
      return
    }

    const now = new Date().toISOString()
    const runId = `run-${Date.now()}`
    const newRun: AutomationRun = {
      id: runId,
      taskId: task.id,
      taskName: task.name,
      prompt: task.prompt,
      model: task.model,
      taskMode: task.taskMode,
      skills: task.skills,
      scheduleSummary: scheduleSummary(task.schedule),
      status: 'queued',
      trigger,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      result: '',
      errorMessage: '',
    }

    setRuns((items) => [newRun, ...items])
    updateTask(task.id, (item) => ({ ...item, updatedAt: now }))
    setActiveTab('runs')
    toast('任务已加入执行队列')

    window.setTimeout(() => {
      setRuns((items) => items.map((run) => (run.id === runId ? { ...run, status: 'running', startedAt: new Date().toISOString() } : run)))
    }, 700)

    window.setTimeout(() => {
      const finishedAt = new Date().toISOString()
      const result = createMockResult(task)
      setRuns((items) => items.map((run) => (run.id === runId ? { ...run, status: 'success', finishedAt, result } : run)))
      updateTask(task.id, (item) => ({ ...item, updatedAt: finishedAt }))
      toast(`“${task.name}”执行完成`)
    }, 2600)
  }

  const pauseTask = (task: AutomationTask) => {
    updateTask(task.id, (item) => ({ ...item, status: 'paused', nextRunAt: null, updatedAt: new Date().toISOString() }))
    setConfirm(null)
    toast('任务已暂停')
  }

  const resumeTask = (task: AutomationTask) => {
    updateTask(task.id, (item) => ({ ...item, status: 'active', nextRunAt: calculateNextRun(item.schedule), updatedAt: new Date().toISOString() }))
    toast('任务已恢复')
  }

  const deleteTask = (task: AutomationTask) => {
    setTasks((items) => items.filter((item) => item.id !== task.id))
    setRuns((items) => items.filter((run) => run.taskId !== task.id))
    if (selectedRun?.taskId === task.id) {
      setSelectedRunId(null)
      setScreen('home')
    }
    setConfirm(null)
    toast('自动化任务已删除')
  }

  const cancelRun = (run: AutomationRun) => {
    const now = new Date().toISOString()
    setRuns((items) => items.map((item) => (item.id === run.id ? { ...item, status: 'cancelled', finishedAt: now, errorMessage: '用户已终止本次运行。' } : item)))
    setConfirm(null)
    toast('已提交终止请求')
  }

  const deleteRun = (run: AutomationRun) => {
    setRuns((items) => items.filter((item) => item.id !== run.id))
    if (selectedRunId === run.id) {
      setSelectedRunId(null)
      setScreen('home')
    }
    setConfirm(null)
    toast('运行记录已删除')
  }

  const rerun = (run: AutomationRun) => {
    const task = tasks.find((item) => item.id === run.taskId)
    if (!task) {
      toast('任务不存在或已删除')
      return
    }
    setScreen('home')
    runTask(task, 'rerun')
  }

  const openRunDetail = (run: AutomationRun) => {
    setSelectedRunId(run.id)
    setScreen('detail')
  }

  const title = screen === 'form' ? (editingTask ? '编辑任务' : '添加任务') : screen === 'detail' ? '运行详情' : '自动化'

  return (
    <div className="mobile-stage">
      <div className="phone-frame" aria-label="COMAC AI 移动端自动化原型">
        <div className="phone-notch" />
        <div className="phone-screen">
          <StatusBar />
          <header className="app-header">
            {screen === 'home' ? (
              <button className="round-icon-button" type="button" aria-label="打开菜单" onClick={() => setDrawerOpen(true)}>
                <Menu size={23} />
              </button>
            ) : (
              <button className="round-icon-button" type="button" aria-label="返回" onClick={() => { setScreen('home'); setEditingTask(null); setSelectedRunId(null) }}>
                <ArrowLeft size={23} />
              </button>
            )}
            <div className="app-title">
              <span>数字分身</span>
              <h1>{title}</h1>
            </div>
            {screen === 'home' ? (
              <button className="round-icon-button compact" type="button" aria-label="添加自动化" onClick={openCreate}>
                <Plus size={22} />
              </button>
            ) : (
              <div className="header-spacer" />
            )}
          </header>

          <main className={`app-main ${screen !== 'home' ? 'is-page' : ''}`}>
            {screen === 'home' && (
              <AutomationHome
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                query={query}
                setQuery={setQuery}
                runQuery={runQuery}
                setRunQuery={setRunQuery}
                visibleTasks={visibleTasks}
                visibleRuns={visibleRuns}
                onCreate={openCreate}
                onEdit={openEdit}
                onRun={runTask}
                onPause={(task) => setConfirm({ type: 'pause-task', task })}
                onResume={resumeTask}
                onDelete={(task) => setConfirm({ type: 'delete-task', task })}
                onOpenRun={openRunDetail}
              />
            )}
            {screen === 'form' && (
              <TaskForm
                initialTask={editingTask ?? createDraft()}
                onCancel={() => { setScreen('home'); setEditingTask(null) }}
                onSave={saveTask}
              />
            )}
            {screen === 'detail' && selectedRun && (
              <RunDetail
                run={selectedRun}
                task={tasks.find((task) => task.id === selectedRun.taskId)}
                onCancel={(run) => setConfirm({ type: 'cancel-run', run })}
                onDelete={(run) => setConfirm({ type: 'delete-run', run })}
                onRerun={rerun}
              />
            )}
          </main>

          {screen === 'home' && <BottomNavigation />}

          <SideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

          {confirm && (
            <ConfirmSheet
              confirm={confirm}
              onCancel={() => setConfirm(null)}
              onConfirm={() => {
                if (confirm.type === 'pause-task') pauseTask(confirm.task)
                if (confirm.type === 'delete-task') deleteTask(confirm.task)
                if (confirm.type === 'cancel-run') cancelRun(confirm.run)
                if (confirm.type === 'delete-run') deleteRun(confirm.run)
              }}
            />
          )}

          <ToastStack toasts={toasts} />
        </div>
      </div>
    </div>
  )
}

function StatusBar() {
  return (
    <div className="status-bar" aria-hidden="true">
      <strong>4:42</strong>
      <span>5G&nbsp;&nbsp;53</span>
    </div>
  )
}

function SideDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className={`drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open}>
      <button className="drawer-scrim" type="button" aria-label="关闭菜单" onClick={onClose} />
      <aside className="side-drawer">
        <div className="drawer-brand">
          <div className="brand-mark">C</div>
          <strong>数字分身</strong>
        </div>
        <nav className="drawer-nav" aria-label="数字分身菜单">
          <button className="drawer-item" type="button" onClick={onClose}>
            <Bot size={20} />
            <span>助理</span>
          </button>
          <button className="drawer-item active" type="button" onClick={onClose}>
            <Clock3 size={20} />
            <span>自动化</span>
            <em>定时任务</em>
          </button>
        </nav>
      </aside>
    </div>
  )
}

function BottomNavigation() {
  return (
    <nav className="bottom-nav" aria-label="底部导航">
      <button className="active" type="button">
        <Sparkles size={25} />
        <span>数字分身</span>
      </button>
      <button type="button">
        <FileClock size={25} />
        <span>任务中心</span>
      </button>
      <button type="button">
        <BriefcaseBusiness size={25} />
        <span>指挥决策</span>
      </button>
      <button type="button">
        <Layers3 size={25} />
        <span>应用中心</span>
      </button>
      <button type="button">
        <User size={25} />
        <span>我的</span>
      </button>
    </nav>
  )
}

type AutomationHomeProps = {
  activeTab: ActiveTab
  setActiveTab: (tab: ActiveTab) => void
  query: string
  setQuery: (value: string) => void
  runQuery: string
  setRunQuery: (value: string) => void
  visibleTasks: AutomationTask[]
  visibleRuns: AutomationRun[]
  onCreate: () => void
  onEdit: (task: AutomationTask) => void
  onRun: (task: AutomationTask) => void
  onPause: (task: AutomationTask) => void
  onResume: (task: AutomationTask) => void
  onDelete: (task: AutomationTask) => void
  onOpenRun: (run: AutomationRun) => void
}

function AutomationHome(props: AutomationHomeProps) {
  const activeTasks = props.visibleTasks.filter((task) => task.status === 'active')
  const pausedTasks = props.visibleTasks.filter((task) => task.status === 'paused')
  const searchValue = props.activeTab === 'tasks' ? props.query : props.runQuery
  const setSearchValue = props.activeTab === 'tasks' ? props.setQuery : props.setRunQuery

  return (
    <div className="automation-home">
      <div className="automation-tabs" role="tablist">
        <button className={props.activeTab === 'tasks' ? 'active' : ''} type="button" onClick={() => props.setActiveTab('tasks')}>
          <Clock3 size={17} />定时任务
        </button>
        <button className={props.activeTab === 'runs' ? 'active' : ''} type="button" onClick={() => props.setActiveTab('runs')}>
          <History size={17} />运行记录
        </button>
      </div>

      <label className="mobile-search">
        <Search size={17} />
        <input
          value={searchValue}
          maxLength={50}
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder={props.activeTab === 'tasks' ? '搜索自动化任务' : '搜索任务或运行记录'}
        />
        {searchValue && <button type="button" aria-label="清除搜索" onClick={() => setSearchValue('')}><X size={15} /></button>}
      </label>

      {props.activeTab === 'tasks' ? (
        <div className="mobile-list" key="tasks-list">
          {props.visibleTasks.length === 0 ? (
            <EmptyState
              icon={<AlarmClock size={31} />}
              title={props.query ? '未找到相关自动化任务' : '还没有自动化任务'}
              actionLabel={props.query ? '清除搜索' : '添加自动化'}
              onAction={props.query ? () => props.setQuery('') : props.onCreate}
            />
          ) : (
            <>
              <TaskGroup
                title="当前"
                tasks={activeTasks}
                onEdit={props.onEdit}
                onRun={props.onRun}
                onPause={props.onPause}
                onResume={props.onResume}
                onDelete={props.onDelete}
              />
              <TaskGroup
                title="已暂停"
                tasks={pausedTasks}
                onEdit={props.onEdit}
                onRun={props.onRun}
                onPause={props.onPause}
                onResume={props.onResume}
                onDelete={props.onDelete}
              />
            </>
          )}
        </div>
      ) : (
        <div className="mobile-list" key="runs-list">
          {props.visibleRuns.length === 0 ? (
            <EmptyState
              icon={<FileClock size={31} />}
              title={props.runQuery ? '未找到相关运行记录' : '暂无运行记录'}
              actionLabel={props.runQuery ? '清除搜索' : undefined}
              onAction={props.runQuery ? () => props.setRunQuery('') : undefined}
            />
          ) : (
            <div className="run-cards">
              {props.visibleRuns.map((run) => <RunCard run={run} key={run.id} onOpen={props.onOpenRun} />)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function EmptyState({ icon, title, actionLabel, onAction }: { icon: React.ReactNode; title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon}</div>
      <h2>{title}</h2>
      {actionLabel && onAction && <button className="mobile-primary" type="button" onClick={onAction}>{actionLabel}</button>}
    </div>
  )
}

function TaskGroup({
  title,
  tasks,
  onEdit,
  onRun,
  onPause,
  onResume,
  onDelete,
}: {
  title: string
  tasks: AutomationTask[]
  onEdit: (task: AutomationTask) => void
  onRun: (task: AutomationTask) => void
  onPause: (task: AutomationTask) => void
  onResume: (task: AutomationTask) => void
  onDelete: (task: AutomationTask) => void
}) {
  if (!tasks.length) return null
  return (
    <section className="task-group">
      <div className="group-title"><span>{title}</span><em>{tasks.length}</em></div>
      {tasks.map((task) => (
        <article className="task-card" key={task.id}>
          <button className="task-card-main" type="button" onClick={() => onEdit(task)}>
            <span className="task-icon"><AlarmClock size={21} /></span>
            <span className="task-copy">
              <strong>{task.name}</strong>
              <small>{scheduleSummary(task.schedule)}</small>
            </span>
            <span className={`task-next ${task.status === 'paused' ? 'paused' : ''}`}>{task.status === 'paused' ? '已暂停' : relativeFuture(task.nextRunAt)}</span>
          </button>
          <div className="task-actions" aria-label={`${task.name} 操作`}>
            <button type="button" aria-label="立即执行" onClick={() => onRun(task)}><Play size={18} /></button>
            <button type="button" aria-label="编辑" onClick={() => onEdit(task)}><Edit3 size={18} /></button>
            {task.status === 'active' ? (
              <button type="button" aria-label="暂停" onClick={() => onPause(task)}><Pause size={18} /></button>
            ) : (
              <button type="button" aria-label="恢复" onClick={() => onResume(task)}><RefreshCw size={18} /></button>
            )}
            <button className="danger" type="button" aria-label="删除" onClick={() => onDelete(task)}><Trash2 size={18} /></button>
          </div>
        </article>
      ))}
    </section>
  )
}

function RunStatusBadge({ status }: { status: RunStatus }) {
  const meta = statusMeta[status]
  const icon = status === 'success' ? <CheckCircle2 size={15} /> : status === 'failed' || status === 'cancelled' ? <XCircle size={15} /> : <LoaderCircle size={15} />
  return <span className={`run-status ${meta.className}`}>{icon}{meta.label}</span>
}

function RunCard({ run, onOpen }: { run: AutomationRun; onOpen: (run: AutomationRun) => void }) {
  return (
    <button className="run-card" type="button" onClick={() => onOpen(run)}>
      <span className="run-card-icon"><Bot size={20} /></span>
      <span className="run-card-main">
        <strong>{run.taskName}</strong>
        <small>{triggerLabel(run.trigger)}</small>
      </span>
      <span className="run-card-meta">
        <RunStatusBadge status={run.status} />
        <time>{formatHistoryTime(run.createdAt)}</time>
      </span>
    </button>
  )
}

function TaskForm({ initialTask, onCancel, onSave }: { initialTask: AutomationTask; onCancel: () => void; onSave: (task: AutomationTask) => void }) {
  const [draft, setDraft] = useState<AutomationTask>(() => structuredClone(initialTask))
  const [errors, setErrors] = useState<{ name?: string; prompt?: string; schedule?: string; skills?: string }>({})
  const isEdit = Boolean(initialTask.id)

  const setScheduleMode = (mode: AutomationSchedule['mode']) => {
    if (mode === 'periodic') setDraft((value) => ({ ...value, schedule: { ...defaultSchedule } }))
    if (mode === 'interval') setDraft((value) => ({ ...value, schedule: { mode: 'interval', value: 2, unit: 'hour' } }))
    if (mode === 'once') {
      const date = new Date(Date.now() + 24 * 60 * 60 * 1000)
      date.setSeconds(0, 0)
      setDraft((value) => ({ ...value, schedule: { mode: 'once', runAt: date.toISOString().slice(0, 16) } }))
    }
    setErrors((value) => ({ ...value, schedule: undefined }))
  }

  const toggleSkill = (skill: string) => {
    setDraft((value) => {
      const selected = value.skills.includes(skill)
      if (!selected && value.skills.length >= 10) {
        setErrors((current) => ({ ...current, skills: '最多选择 10 个技能' }))
        return value
      }
      return { ...value, skills: selected ? value.skills.filter((item) => item !== skill) : [...value.skills, skill] }
    })
    setErrors((value) => ({ ...value, skills: undefined }))
  }

  const submit = () => {
    const nextErrors: typeof errors = {}
    if (!draft.name.trim()) nextErrors.name = '请输入任务名称'
    if (draft.name.trim().length > 50) nextErrors.name = '任务名称不能超过 50 个字符'
    if (!draft.prompt.trim()) nextErrors.prompt = '请输入任务提示词'
    if (draft.prompt.length > 10000) nextErrors.prompt = '提示词不能超过 10,000 个字符'
    if (draft.schedule.mode === 'periodic' && draft.schedule.frequency === 'weekly' && draft.schedule.weekdays.length === 0) nextErrors.schedule = '请至少选择一个执行日'
    if (draft.schedule.mode === 'interval') {
      if (!Number.isInteger(draft.schedule.value)) nextErrors.schedule = '执行间隔必须为整数'
      if (draft.schedule.unit === 'minute' && draft.schedule.value < 15) nextErrors.schedule = '执行间隔不能少于 15 分钟'
      if (draft.schedule.unit === 'minute' && draft.schedule.value > 1440) nextErrors.schedule = '执行间隔不能超过 30 天'
      if (draft.schedule.unit === 'hour' && (draft.schedule.value < 1 || draft.schedule.value > 720)) nextErrors.schedule = '执行间隔不能超过 30 天'
      if (draft.schedule.unit === 'day' && (draft.schedule.value < 1 || draft.schedule.value > 30)) nextErrors.schedule = '执行间隔不能超过 30 天'
    }
    if (draft.schedule.mode === 'once' && new Date(draft.schedule.runAt).getTime() < Date.now() + 5 * 60_000) nextErrors.schedule = '执行时间至少需要晚于当前时间 5 分钟'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    onSave({ ...draft, name: draft.name.trim(), prompt: draft.prompt.trim() })
  }

  return (
    <div className="form-page">
      <div className="form-scroll">
        <section className="form-section">
          <label htmlFor="task-name">名称 <em>*</em></label>
          <input
            id="task-name"
            value={draft.name}
            maxLength={51}
            onChange={(event) => { setDraft({ ...draft, name: event.target.value }); setErrors({ ...errors, name: undefined }) }}
            placeholder="例如：每日适航动态推送"
          />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </section>

        <section className="form-section">
          <label htmlFor="task-prompt">提示词 <em>*</em></label>
          <textarea
            id="task-prompt"
            value={draft.prompt}
            maxLength={10001}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submit()
            }}
            onChange={(event) => { setDraft({ ...draft, prompt: event.target.value }); setErrors({ ...errors, prompt: undefined }) }}
            placeholder="描述需要 COMAC AI 定时完成的任务、输入范围和输出要求"
          />
          {draft.prompt.length >= 8000 && <span className="field-count">已输入 {draft.prompt.length} / 10,000</span>}
          {errors.prompt && <span className="field-error">{errors.prompt}</span>}
        </section>

        <section className="form-section">
          <label htmlFor="task-model">模型 <em>*</em></label>
          <select id="task-model" value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })}>
            {modelOptions.map((model) => <option key={model}>{model}</option>)}
          </select>
        </section>

        <section className="form-section">
          <label htmlFor="task-mode">模式选择 <em>*</em></label>
          <select id="task-mode" value={draft.taskMode} onChange={(event) => setDraft({ ...draft, taskMode: event.target.value as TaskMode })}>
            {taskModeOptions.map((mode) => <option key={mode}>{mode}</option>)}
          </select>
        </section>

        <section className="form-section">
          <label>技能</label>
          <div className="skill-grid">
            {skillOptions.map((skill) => (
              <button className={draft.skills.includes(skill) ? 'active' : ''} type="button" key={skill} onClick={() => toggleSkill(skill)}>
                {draft.skills.includes(skill) && <Check size={15} />}
                {skill}
              </button>
            ))}
          </div>
          {errors.skills && <span className="field-error">{errors.skills}</span>}
        </section>

        <section className="form-section">
          <label>执行频率 <em>*</em></label>
          <div className="schedule-tabs">
            <button className={draft.schedule.mode === 'periodic' ? 'active' : ''} type="button" onClick={() => setScheduleMode('periodic')}>周期</button>
            <button className={draft.schedule.mode === 'interval' ? 'active' : ''} type="button" onClick={() => setScheduleMode('interval')}>按间隔</button>
            <button className={draft.schedule.mode === 'once' ? 'active' : ''} type="button" onClick={() => setScheduleMode('once')}>单次</button>
          </div>

          {draft.schedule.mode === 'periodic' && (
            <div className="schedule-panel">
              <select value={draft.schedule.frequency} onChange={(event) => setDraft((value) => value.schedule.mode === 'periodic' ? { ...value, schedule: { ...value.schedule, frequency: event.target.value as 'daily' | 'weekly' | 'monthly' } } : value)}>
                <option value="daily">每天</option>
                <option value="weekly">每周</option>
                <option value="monthly">每月</option>
              </select>
              {draft.schedule.frequency === 'weekly' && (
                <div className="weekday-grid">
                  {['一', '二', '三', '四', '五', '六', '日'].map((name, index) => {
                    const day = index + 1
                    const selected = draft.schedule.mode === 'periodic' && draft.schedule.weekdays.includes(day)
                    return (
                      <button className={selected ? 'active' : ''} type="button" key={name} onClick={() => setDraft((value) => value.schedule.mode === 'periodic' ? { ...value, schedule: { ...value.schedule, weekdays: selected ? value.schedule.weekdays.filter((weekday) => weekday !== day) : [...value.schedule.weekdays, day].sort() } } : value)}>
                        周{name}
                      </button>
                    )
                  })}
                </div>
              )}
              {draft.schedule.frequency === 'monthly' && (
                <label className="inline-field">每月<input type="number" min="1" max="31" value={draft.schedule.dayOfMonth} onChange={(event) => setDraft((value) => value.schedule.mode === 'periodic' ? { ...value, schedule: { ...value.schedule, dayOfMonth: Number(event.target.value) } } : value)} />日</label>
              )}
              <label className="inline-field"><Clock3 size={17} /><input type="time" value={draft.schedule.time} onChange={(event) => setDraft((value) => value.schedule.mode === 'periodic' ? { ...value, schedule: { ...value.schedule, time: event.target.value } } : value)} /></label>
            </div>
          )}

          {draft.schedule.mode === 'interval' && (
            <div className="schedule-panel inline">
              <span>每</span>
              <input type="number" min="1" value={draft.schedule.value} onChange={(event) => { setDraft((value) => value.schedule.mode === 'interval' ? { ...value, schedule: { ...value.schedule, value: Number(event.target.value) } } : value); setErrors({ ...errors, schedule: undefined }) }} />
              <select value={draft.schedule.unit} onChange={(event) => setDraft((value) => value.schedule.mode === 'interval' ? { ...value, schedule: { ...value.schedule, unit: event.target.value as 'minute' | 'hour' | 'day' } } : value)}>
                <option value="minute">分钟</option>
                <option value="hour">小时</option>
                <option value="day">天</option>
              </select>
            </div>
          )}

          {draft.schedule.mode === 'once' && (
            <div className="schedule-panel">
              <label className="inline-field wide"><CalendarDays size={17} /><input type="datetime-local" value={draft.schedule.runAt} onChange={(event) => { setDraft({ ...draft, schedule: { mode: 'once', runAt: event.target.value } }); setErrors({ ...errors, schedule: undefined }) }} /></label>
            </div>
          )}
          {errors.schedule && <span className="field-error">{errors.schedule}</span>}
        </section>
      </div>

      <footer className="form-footer">
        <button className="mobile-secondary" type="button" onClick={onCancel}>取消</button>
        <button className="mobile-primary" type="button" onClick={submit}>{isEdit ? '保存修改' : '保存'}</button>
      </footer>
    </div>
  )
}

function RunDetail({
  run,
  task,
  onCancel,
  onDelete,
  onRerun,
}: {
  run: AutomationRun
  task?: AutomationTask
  onCancel: (run: AutomationRun) => void
  onDelete: (run: AutomationRun) => void
  onRerun: (run: AutomationRun) => void
}) {
  const active = run.status === 'queued' || run.status === 'running'
  const canRerun = (run.status === 'failed' || run.status === 'cancelled') && Boolean(task)

  return (
    <div className="detail-page">
      <div className="detail-scroll">
        <section className="detail-head">
          <div>
            <RunStatusBadge status={run.status} />
            <h2>{run.taskName}</h2>
          </div>
          <span>{run.id}</span>
        </section>

        <dl className="detail-grid">
          <div><dt>触发方式</dt><dd>{triggerLabel(run.trigger)}</dd></div>
          <div><dt>计划</dt><dd>{run.scheduleSummary}</dd></div>
          <div><dt>创建时间</dt><dd>{formatDateTime(run.createdAt)}</dd></div>
          <div><dt>开始时间</dt><dd>{formatDateTime(run.startedAt)}</dd></div>
          <div><dt>完成时间</dt><dd>{formatDateTime(run.finishedAt)}</dd></div>
          <div><dt>模型</dt><dd>{run.model}</dd></div>
          <div><dt>模式</dt><dd>{run.taskMode}</dd></div>
        </dl>

        {active && (
          <div className="running-strip">
            <LoaderCircle size={19} />
            <span>{run.status === 'queued' ? '等待执行资源' : 'COMAC AI 正在执行任务'}</span>
          </div>
        )}

        <section className="detail-section">
          <h3>输入快照</h3>
          <div className="snapshot-meta">
            {run.skills.length ? run.skills.map((skill) => <span key={skill}>{skill}</span>) : <span>未选择技能</span>}
          </div>
          <pre>{run.prompt}</pre>
        </section>

        <section className="detail-section">
          <h3>输出结果</h3>
          {run.status === 'success' && <pre className="result">{run.result}</pre>}
          {run.status === 'failed' && <div className="error-box">{run.errorMessage}</div>}
          {run.status === 'cancelled' && <div className="error-box muted">{run.errorMessage || '本次运行已取消。'}</div>}
          {(run.status === 'queued' || run.status === 'running') && <div className="result-placeholder">任务完成后，结果会显示在这里。</div>}
        </section>
      </div>

      <footer className="detail-footer">
        {active && <button className="mobile-danger" type="button" onClick={() => onCancel(run)}>终止运行</button>}
        {canRerun && <button className="mobile-secondary" type="button" onClick={() => onRerun(run)}><RotateCcw size={17} />重新执行</button>}
        <button className="mobile-secondary danger-text" type="button" onClick={() => onDelete(run)}><Trash2 size={17} />删除记录</button>
      </footer>
    </div>
  )
}

function ConfirmSheet({ confirm, onCancel, onConfirm }: { confirm: ConfirmState; onCancel: () => void; onConfirm: () => void }) {
  const copy = (() => {
    if (confirm.type === 'pause-task') return { icon: <CirclePause size={22} />, title: `暂停“${confirm.task.name}”？`, body: '暂停后不会再产生新的计划执行，正在执行的任务不会被终止。', action: '暂停任务', danger: false }
    if (confirm.type === 'delete-task') return { icon: <Trash2 size={22} />, title: `删除“${confirm.task.name}”？`, body: '删除后不会再产生新的计划执行，该任务的运行记录也会一起删除。', action: '删除任务', danger: true }
    if (confirm.type === 'cancel-run') return { icon: <XCircle size={22} />, title: '终止本次运行？', body: '终止后，本次运行将停止，已产生的中间结果可能不会保留。', action: '终止运行', danger: true }
    return { icon: <Trash2 size={22} />, title: '删除这条运行记录？', body: '删除后，该运行记录将从运行记录列表中移除，不会删除自动化任务配置。', action: '删除记录', danger: true }
  })()

  return (
    <div className="confirm-layer">
      <button className="confirm-scrim" aria-label="取消" type="button" onClick={onCancel} />
      <section className="confirm-sheet" role="dialog" aria-modal="true">
        <div className={`confirm-symbol ${copy.danger ? 'danger' : ''}`}>{copy.icon}</div>
        <h2>{copy.title}</h2>
        <p>{copy.body}</p>
        <div className="confirm-actions">
          <button className="mobile-secondary" type="button" onClick={onCancel}>取消</button>
          <button className={copy.danger ? 'mobile-danger' : 'mobile-primary'} type="button" onClick={onConfirm}>{copy.action}</button>
        </div>
      </section>
    </div>
  )
}

function ToastStack({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => <div className="toast" key={toast.id}><Check size={15} />{toast.message}</div>)}
    </div>
  )
}

export default MobileAutomationApp
