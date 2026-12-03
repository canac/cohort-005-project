import { data } from "react-router";
import type { WriteFailure } from "./types";

export function throwWriteFailure(reason: WriteFailure): never {
  switch (reason) {
    case "not-enrolled":
      throw data("Enroll in this course to record progress", { status: 403 });
    case "unknown-lesson":
      throw data("Lesson not found", { status: 404 });
    case "unknown-quiz":
      throw data("Quiz not found", { status: 404 });
    case "negative-position":
      throw data("Invalid watch position", { status: 400 });
  }
}
