"use client";
import { SceneTasks } from "./scenes/SceneTasks";
import { SceneCalendar } from "./scenes/SceneCalendar";
import { SceneReflect } from "./scenes/SceneReflect";
import { SceneDashboard } from "./scenes/SceneDashboard";

export function TourScenes() {
  return (
    <>
      <SceneTasks />
      <SceneCalendar />
      <SceneReflect />
      <SceneDashboard />
    </>
  );
}
