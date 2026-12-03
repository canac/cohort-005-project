import { data } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/api.video-tracking";
import { getCurrentUserId } from "~/lib/session";
import { parseJsonBody } from "~/lib/validation";
import { courseProgress } from "~/modules/course-progress/index.server";

const videoTrackingSchema = z.object({
  lessonId: z.number(),
  eventType: z.string(),
  positionSeconds: z.number(),
});

export async function action({ request }: Route.ActionArgs) {
  const currentUserId = await getCurrentUserId(request);
  if (!currentUserId) {
    throw data("Unauthorized", { status: 401 });
  }

  const parsed = await parseJsonBody(request, videoTrackingSchema);

  if (!parsed.success) {
    throw data("Invalid parameters", { status: 400 });
  }

  const { lessonId, eventType, positionSeconds } = parsed.data;

  const recorded = courseProgress.recordWatch(
    currentUserId,
    lessonId,
    { eventType, positionSeconds },
    new Date()
  );

  if (!recorded.ok) {
    switch (recorded.reason) {
      case "not-enrolled":
        throw data("Enroll in this course to record progress", {
          status: 403,
        });
      case "unknown-lesson":
      case "unknown-quiz":
        throw data("Lesson not found", { status: 404 });
      case "negative-position":
        throw data("Invalid watch position", { status: 400 });
    }
  }

  return { success: true };
}
