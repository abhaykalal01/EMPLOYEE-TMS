import { getGithubActivityForTask, getIssueRepositoriesForTask, getTaskById } from "@/services/taskService";
import { notFound } from "next/navigation";
import GithubIssuePanel from "./GithubIssuePanel";

export default async function TaskDetails({
  params,
}) {
  const { id } = await params;

  const task = await getTaskById(id);

  if (!task) {
    notFound();
  }

  const [repositories, githubActivity] = await Promise.all([
    getIssueRepositoriesForTask(id).catch(() => []),
    getGithubActivityForTask(id).catch(() => ({ activity: [], pullRequests: [] })),
  ]);

  return (
    <div>
      <h1 className="text-3xl font-bold">
        {task.title}
      </h1>
      <p className="mt-3">
        Status : {task.status}
      </p>
      <GithubIssuePanel taskId={task._id} initialIssue={task.githubIssue} initialStatus={task.status} repositories={repositories} initialActivity={githubActivity.activity} initialPullRequests={githubActivity.pullRequests} />
    </div>
  );
}
