import {
  ProjectItem,
  ProjectTaskItem,
  WorkChunkItem
} from '../types/index.js';

export interface SubtaskSummary {
  completed: number;
  total: number;
}

export interface WorkChunkMetrics {
  progress: number;
  taskCount: number;
  completedTaskCount: number;
  inProgressTaskCount: number;
  subtaskCount: number;
  completedSubtaskCount: number;
  isDerivedFromTasks: boolean;
}

export interface ProjectMetrics {
  progress: number;
  chunkCount: number;
  completedChunkCount: number;
  taskCount: number;
  completedTaskCount: number;
  subtaskCount: number;
  completedSubtaskCount: number;
  unassignedTaskCount: number;
  isDerivedFromChunks: boolean;
}

/**
 * Counts completed vs total subtasks for a task.
 */
export function getSubtaskSummary(task: ProjectTaskItem): SubtaskSummary {
  const list = Array.isArray(task.subtasks) ? task.subtasks : [];
  if (list.length === 0) return { completed: 0, total: 0 };
  const completed = list.filter(s => Boolean(s.completed)).length;
  return { completed, total: list.length };
}

/**
 * Single source of truth for Task progress (0..100):
 * - If task status is 'done' => 100
 * - Else if subtasks exist => ratio of completed subtasks (capped at 99 while task is not 'done')
 * - Else if task status is 'in_progress' => 50
 * - Else ('todo') => 0
 */
export function computeTaskProgress(task: ProjectTaskItem): number {
  if (task.status === 'done') return 100;
  const { completed, total } = getSubtaskSummary(task);
  if (total > 0) {
    const pct = Math.round((completed / total) * 100);
    return Math.min(99, Math.max(0, pct));
  }
  if (task.status === 'in_progress') return 50;
  return 0;
}

/**
 * Returns Work Chunks belonging to a project sorted by sortOrder ASC, then startDate ASC.
 */
export function getWorkChunksForProject(
  workChunks: WorkChunkItem[],
  projectId: string
): WorkChunkItem[] {
  return workChunks
    .filter(c => c.projectId === projectId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt));
}

/**
 * Returns Tasks belonging to a specific Work Chunk, sorted cleanly.
 */
export function getTasksForWorkChunk(
  projectTasks: ProjectTaskItem[],
  projectId: string,
  workChunkId: string
): ProjectTaskItem[] {
  return projectTasks
    .filter(t => t.projectId === projectId && t.workChunkId === workChunkId)
    .sort((a, b) => a.orderIndex - b.orderIndex || a.scheduledDate.localeCompare(b.scheduledDate));
}

/**
 * Returns legacy or unassigned Tasks for a project whose workChunkId is missing or no longer points to an existing chunk.
 */
export function getUnassignedTasksForProject(
  projectTasks: ProjectTaskItem[],
  workChunks: WorkChunkItem[],
  projectId: string
): ProjectTaskItem[] {
  const chunkIds = new Set(workChunks.filter(c => c.projectId === projectId).map(c => c.id));
  return projectTasks
    .filter(t => t.projectId === projectId && (!t.workChunkId || !chunkIds.has(t.workChunkId)))
    .sort((a, b) => a.orderIndex - b.orderIndex || a.scheduledDate.localeCompare(b.scheduledDate));
}

/**
 * Single source of truth for Work Chunk progress (0..100):
 * - When Tasks exist in the chunk => arithmetic mean of its Tasks' progress (strictly derived).
 * - When the Work Chunk has NO Tasks (empty) => 100 if chunk.status === 'completed', otherwise 0.
 */
export function computeWorkChunkMetrics(
  chunk: WorkChunkItem,
  chunkTasks: ProjectTaskItem[]
): WorkChunkMetrics {
  const taskCount = chunkTasks.length;
  const completedTaskCount = chunkTasks.filter(t => t.status === 'done').length;
  const inProgressTaskCount = chunkTasks.filter(t => t.status === 'in_progress').length;
  let subtaskCount = 0;
  let completedSubtaskCount = 0;
  let progressSum = 0;

  for (const t of chunkTasks) {
    progressSum += computeTaskProgress(t);
    const sub = getSubtaskSummary(t);
    subtaskCount += sub.total;
    completedSubtaskCount += sub.completed;
  }

  const progress =
    taskCount > 0
      ? Math.round(progressSum / taskCount)
      : chunk.status === 'completed'
      ? 100
      : 0;

  return {
    progress,
    taskCount,
    completedTaskCount,
    inProgressTaskCount,
    subtaskCount,
    completedSubtaskCount,
    isDerivedFromTasks: taskCount > 0
  };
}

/**
 * Single source of truth for Project progress (0..100):
 * - When Work Chunks exist => strictly derived as the arithmetic mean of its Work Chunks' progress.
 * - Fallback for legacy projects without Work Chunks yet:
 *   - If direct Tasks exist => arithmetic mean of those Tasks' progress.
 *   - If Project is completely empty => 100 if project.status === 'completed', otherwise 0.
 */
export function computeProjectMetrics(
  project: ProjectItem,
  allWorkChunks: WorkChunkItem[],
  allProjectTasks: ProjectTaskItem[]
): ProjectMetrics {
  const projectChunks = getWorkChunksForProject(allWorkChunks, project.id);
  const allTasksForProj = allProjectTasks.filter(t => t.projectId === project.id);
  const unassignedTasks = getUnassignedTasksForProject(allProjectTasks, allWorkChunks, project.id);

  let completedChunkCount = 0;
  let chunkProgressSum = 0;

  for (const chunk of projectChunks) {
    const chunkTasks = getTasksForWorkChunk(allTasksForProj, project.id, chunk.id);
    const m = computeWorkChunkMetrics(chunk, chunkTasks);
    chunkProgressSum += m.progress;
    if (m.progress === 100 && (m.taskCount > 0 || chunk.status === 'completed')) {
      completedChunkCount += 1;
    }
  }

  let subtaskCount = 0;
  let completedSubtaskCount = 0;
  let directTaskProgressSum = 0;
  for (const t of allTasksForProj) {
    directTaskProgressSum += computeTaskProgress(t);
    const sub = getSubtaskSummary(t);
    subtaskCount += sub.total;
    completedSubtaskCount += sub.completed;
  }

  const completedTaskCount = allTasksForProj.filter(t => t.status === 'done').length;

  let progress = 0;
  if (projectChunks.length > 0) {
    progress = Math.round(chunkProgressSum / projectChunks.length);
  } else if (allTasksForProj.length > 0) {
    progress = Math.round(directTaskProgressSum / allTasksForProj.length);
  } else {
    progress = project.status === 'completed' ? 100 : 0;
  }

  return {
    progress,
    chunkCount: projectChunks.length,
    completedChunkCount,
    taskCount: allTasksForProj.length,
    completedTaskCount,
    subtaskCount,
    completedSubtaskCount,
    unassignedTaskCount: unassignedTasks.length,
    isDerivedFromChunks: projectChunks.length > 0
  };
}
