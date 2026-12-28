import { Comments } from "@/components/Comments";
import { stepPath } from "@/lib/journeys";
import type { App } from "@/lib/apps";

/** The discussion of one step of a user journey. `embedded`: inside the step's details, without its own title and height. */
export const StepComments = ({ app, stepId, image, embedded }: { app: App; stepId: string; image?: string; embedded?: boolean }) => (
  <Comments screenId={stepId} app={app} image={image} embedded={embedded} pathFor={(commentId) => stepPath(app.id, stepId, commentId)} about={`a step of ${app.name}'s user journey`} />
);
