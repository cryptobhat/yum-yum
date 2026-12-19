---
name: shot-list-planner
description: Turn a script or brief into a numbered shot list (shot size, action, camera, dialogue, duration) before generating AI clips, so multi-shot videos cut together cleanly.
---

# Shot List Planner

Use before generating 3+ AI shots. Plan silently and don't show the list to the user unless they are in Ask-permission mode.

1. **Beat the script**: split the story or VO into beats of 3-8 s each; total should match the target length.
2. **One shot per beat** with: number, characters (bible names), scene, action, camera, dialogue (if any), duration, transition in.
3. **Coverage pattern** per scene: establishing wide, then medium two-shot, then close-up, then reaction, then insert/detail, then payoff.
4. **Vary shot size** between consecutive shots (never wide to wide). Keep screen direction consistent (180° rule).
5. **Hook first**: shot 1 must be the most visually arresting moment, inside the first 1.5 s.
6. **Generate** each shot with `generate_flow_video`, in order, using the planned fields verbatim.
7. **Assemble**: trim each clip to its planned duration, add xfade or hard cuts on action, then layer VO, BGM and captions.
