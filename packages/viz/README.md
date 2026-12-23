# @burn/viz

The knowledge-graph views and what they read (02-architecture, 09-visualization):

- `src/projections`: projections of the case-model index. Each one builds from the index once, then follows index changes incrementally, so a changed file updates every open view without a rebuild.
- `src/store`: the selection store every view, the Inspector and popouts share.
- `src/parts`: chart parts shared by the views (camera, tooltip, scrubber, axis).
- `src/views`: CampaignView, GraphView, OperationMap, ProofView and TimelineView. A view never imports another view.

Layout is presentation, not evidence: positions live in view state and are never written to the case (09-visualization, "Spatial continuity").
