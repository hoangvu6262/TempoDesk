import type { AxiosInstance } from 'axios'

export const statusColors = [
  'gray',
  'blue',
  'green',
  'purple',
  'orange',
  'red',
] as const
export type StatusColor = (typeof statusColors)[number]
export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type ExpectedStatus = { id: string; rowVersion: number }
export type ProjectTaskStatus = ExpectedStatus & {
  name: string
  color: StatusColor
  category: TaskStatus
  sortKey: number
  isDefault: boolean
}

export const statusVersion = ({
  id,
  rowVersion,
}: ExpectedStatus): ExpectedStatus => ({ id, rowVersion })

export function projectTaskStatusApi(
  client: AxiosInstance,
  workspace: string,
  project: string,
) {
  const path = `/api/workspaces/${encodeURIComponent(workspace)}/projects/${encodeURIComponent(project)}/statuses`
  const statusPath = (status: string) => `${path}/${encodeURIComponent(status)}`
  return {
    list: async () => (await client.get<ProjectTaskStatus[]>(path)).data,
    create: (name: string, color: StatusColor, category: TaskStatus) =>
      client.post(path, { name, color, category }),
    update: (
      { id, rowVersion }: ExpectedStatus,
      name: string,
      color: StatusColor,
    ) => client.patch(statusPath(id), { name, color, rowVersion }),
    reorder: (order: ExpectedStatus[]) => client.put(`${path}/order`, order),
    setDefault: (current: ExpectedStatus, candidate: ExpectedStatus) =>
      client.put(`${path}/default`, { current, candidate }),
    deleteImpact: async (id: string) =>
      (
        await client.get<{ taskCount: number; rowVersion: number }>(
          `${statusPath(id)}/delete-impact`,
        )
      ).data,
    remove: (
      { id, rowVersion }: ExpectedStatus,
      expectedTaskCount: number,
      replacement: ExpectedStatus | null,
      confirmCategoryChange: boolean,
    ) =>
      client.delete(statusPath(id), {
        data: {
          rowVersion,
          expectedTaskCount,
          replacement,
          confirmCategoryChange,
        },
      }),
  }
}
