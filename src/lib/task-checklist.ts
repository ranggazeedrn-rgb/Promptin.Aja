import type { TaskPromptItem } from '../types';

export type TaskStatusFilter = 'all' | 'todo' | 'done';
export type SubtaskStatusFilter = 'all' | 'pending' | 'completed';

export function subtaskStorageKey(taskNum: number, subId: string): string {
  return `${taskNum}:${subId}`;
}

export interface TaskSubtaskStats {
  total: number;
  done: number;
  pending: number;
  hasPending: boolean;
  hasCompleted: boolean;
}

export function getTaskSubtaskStats(
  task: TaskPromptItem,
  subChecklist: Record<string, boolean>
): TaskSubtaskStats {
  const subtasks = task.subtasks ?? [];
  const total = subtasks.length;
  if (total === 0) {
    return {
      total: 0,
      done: 0,
      pending: 0,
      hasPending: false,
      hasCompleted: false
    };
  }

  let done = 0;
  for (const sub of subtasks) {
    if (subChecklist[subtaskStorageKey(task.n, sub.id)]) {
      done += 1;
    }
  }
  const pending = total - done;

  return {
    total,
    done,
    pending,
    hasPending: pending > 0,
    hasCompleted: done === total
  };
}

export interface OverallSubtaskTotals {
  totalSubtasks: number;
  doneSubtasks: number;
  tasksWithPendingSubtasks: number;
  tasksWithCompletedSubtasks: number;
}

export function getOverallSubtaskTotals(
  tasks: ReadonlyArray<TaskPromptItem>,
  subChecklist: Record<string, boolean>
): OverallSubtaskTotals {
  let totalSubtasks = 0;
  let doneSubtasks = 0;
  let tasksWithPendingSubtasks = 0;
  let tasksWithCompletedSubtasks = 0;

  for (const task of tasks) {
    const stats = getTaskSubtaskStats(task, subChecklist);
    totalSubtasks += stats.total;
    doneSubtasks += stats.done;
    if (stats.hasPending) tasksWithPendingSubtasks += 1;
    if (stats.hasCompleted) tasksWithCompletedSubtasks += 1;
  }

  return {
    totalSubtasks,
    doneSubtasks,
    tasksWithPendingSubtasks,
    tasksWithCompletedSubtasks
  };
}

export function filterTasksByStatusAndSubtasks(
  tasks: ReadonlyArray<TaskPromptItem>,
  checklist: Record<number, boolean>,
  subChecklist: Record<string, boolean>,
  taskFilter: TaskStatusFilter,
  subtaskFilter: SubtaskStatusFilter
): TaskPromptItem[] {
  return tasks.filter((task) => {
    const isTaskDone = Boolean(checklist[task.n]);
    if (taskFilter === 'todo' && isTaskDone) return false;
    if (taskFilter === 'done' && !isTaskDone) return false;

    if (subtaskFilter !== 'all') {
      const stats = getTaskSubtaskStats(task, subChecklist);
      if (subtaskFilter === 'pending' && !stats.hasPending) return false;
      if (subtaskFilter === 'completed' && !stats.hasCompleted) return false;
    }

    return true;
  });
}

export function formatSubtasksMarkdownChecklist(
  prdTitle: string,
  tasks: ReadonlyArray<TaskPromptItem>,
  checklist: Record<number, boolean>,
  subChecklist: Record<string, boolean>
): string {
  const totals = getOverallSubtaskTotals(tasks, subChecklist);
  const lines: string[] = [
    `# Checklist Sub-task: ${prdTitle}`,
    ''
  ];

  if (totals.totalSubtasks > 0) {
    lines.push(
      `> Progres sub-task: ${totals.doneSubtasks}/${totals.totalSubtasks} selesai`,
      ''
    );
  }

  for (const task of tasks) {
    const taskDone = Boolean(checklist[task.n]);
    const subtasks = task.subtasks ?? [];
    const stats = getTaskSubtaskStats(task, subChecklist);
    const taskBadge = taskDone ? 'Selesai' : `${stats.done}/${stats.total} sub-task`;

    lines.push(`## Task ${task.num} · ${task.title} (${taskBadge})`);

    if (subtasks.length > 0) {
      for (const sub of subtasks) {
        const checked = Boolean(subChecklist[subtaskStorageKey(task.n, sub.id)]);
        lines.push(`- [${checked ? 'x' : ' '}] ${sub.title}`);
      }
    } else {
      lines.push(`- [${taskDone ? 'x' : ' '}] ${task.title}`);
    }

    lines.push('');
  }

  return lines.join('\n').trim();
}
