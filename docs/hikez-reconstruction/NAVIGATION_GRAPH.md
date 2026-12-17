# Navigation graph

Observed reference paths are shown below. They are not a claim that all app screens are covered.

```mermaid
flowchart TD
  Journal --> Sort
  Journal --> ProFilters[Filters: Pro restricted]
  Journal --> Add[New hike: Trail step]
  Map --> MyHikes[My hikes: empty map]
  Map --> Community[Community: join prompt]
  Map --> Layers[Base map menu]
  Start --> Walk[Just walk: recording preview]
  Walk --> Collapsed[Collapsed stats]
  Collapsed --> Walk
  Start --> Planner[Plan a route]
  Planner --> Search[Place search and keyboard]
  Start --> Add
  Routes --> EmptyLibrary[Empty GPX library]
  Profile --> Settings
  Settings --> Navigation[Off-trail alert settings]
  Settings --> Offline[Offline maps information]
```

NeoTrail uses Expo Router routes `/journal`, `/map`, `/start`, `/routes`, `/profile`, `/settings`, `/add`, `/record`, `/planner`, and `/hike/[id]`. Its tabs use `expo-router/ui`. Recording and planning are full-screen routes; importing a past hike is a modal route. The reference app uses native iOS navigation; its internal architecture is not known.
