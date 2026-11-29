---
tags: [skill-creator, mobile]
max_turns: 60
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Our notes app needs a Settings screen where people pick the app theme: System, Light or Dark. The choice is already stored by the preferences service. It has to work on iOS too, including when the app is restored after being killed. Add it with tests. No Gradle on this machine; don't build.
