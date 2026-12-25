import { subtaskStorageKey } from '../lib/task-checklist';
import type { TaskPromptItem } from '../types';

export { subtaskStorageKey };

export function loadSubChecklist(prdId: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(`task-subchecklist-${prdId || 'sample'}`);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // Ignore storage error
  }
  return {};
}

export function saveSubChecklist(prdId: string, map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(`task-subchecklist-${prdId || 'sample'}`, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export function TaskSubtasksList({
  task,
  subChecklist,
  onToggle
}: {
  task: TaskPromptItem;
  subChecklist: Record<string, boolean>;
  onToggle: (taskNum: number, subId: string, checked: boolean) => void;
}) {
  const subtasks = task.subtasks;
  if (!subtasks || subtasks.length === 0) return null;

  const doneSub = subtasks.filter((sub) =>
    Boolean(subChecklist[subtaskStorageKey(task.n, sub.id)])
  ).length;

  return (
    <div className="task-subtasks" aria-label={`Daftar sub-task untuk Task ${task.num}`}>
      <div className="task-subtasks__head">
        <span className="task-subtasks__label mono">SUB-TASK LANGKAH KERJA</span>
        <span className="task-subtasks__count mono tabular-nums">
          {doneSub}/{subtasks.length} SELESAI
        </span>
      </div>
      <ul className="task-subtasks__list">
        {subtasks.map((sub) => {
          const checked = Boolean(subChecklist[subtaskStorageKey(task.n, sub.id)]);
          return (
            <li key={sub.id} className={`task-subtask${checked ? ' is-checked' : ''}`}>
              <label className="task-subtask__label">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  aria-label={`Sub-task ${sub.title}`}
                  onChange={(event) => onToggle(task.n, sub.id, event.target.checked)}
                />
                <span className="task-checkbox__box task-subtask__box" aria-hidden="true" />
                <span className="task-subtask__text">{sub.title}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
