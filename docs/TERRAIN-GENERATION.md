# Terrain guidelines for engine editing and generation skills

Each gameplay type defines a versioned terrain contract in its own project. Terrain is authoritative spatial data, separate from generated art. Define units, elevation direction, collision bounds, traversal capabilities, construction support, destructibility, resource concealment and migration rules during bootstrap.

The generation sequence is landforms → traversal/return routes → resources/objectives → validation → compatible art. Build varied elevations and interiors around the game's actual movement capabilities. Validate arrival clearance, exits, round-trip reachability, mandatory resources, supported construction, and finite excavation/economy budgets. Avoid decorative terrain that disagrees with collision or mandatory deposits buried without an implemented means of reaching them.

Render 2D, 2.5D and 3D as projections of the same accepted terrain revision. View changes do not move deposits or change jump height, mining reach, collision or machine adjacency. Generated texture/model details cannot secretly create hazards, passages or rewards. Destruction, excavation and construction are persisted gameplay changes; style regeneration replaces resources only.

Infinite Automation implements a destructible voxel cross-section with hills, a natural arch, a stair-access cave and buried seams. Its project-owned [terrain contract](../../games/infinite-automation/docs/TERRAIN-GENERATION.md) specifies bounds, templates, materials and validators. Other gameplay types must define their own contracts rather than inherit platformer assumptions.
