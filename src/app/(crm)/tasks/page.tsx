import type { Metadata } from "next";
import { todayIn } from "@/lib/dates";
import { requireViewer } from "@/modules/auth/viewer";
import { getSettings } from "@/modules/settings/service";
import { listTasks } from "@/modules/tasks/service";
import { Card, EmptyState, PageHeader } from "@/ui/Page";
import { AddTaskButton, TaskList } from "./TaskControls";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  const viewer = await requireViewer();
  const [tasks, settings] = await Promise.all([listTasks(viewer), getSettings()]);

  return (
    <>
      <PageHeader
        title="Tasks"
        description="Things to do, soonest first. Tasks for one person only show up for them."
        actions={<AddTaskButton label="New task" size="md" variant="primary" />}
      />
      {tasks.length === 0 ? (
        <EmptyState title="Nothing to do">Add a task here, or from any lead card or customer.</EmptyState>
      ) : (
        <Card>
          <TaskList tasks={tasks} today={todayIn(settings.time_zone)} />
        </Card>
      )}
    </>
  );
}
