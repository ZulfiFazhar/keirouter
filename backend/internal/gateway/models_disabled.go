package gateway

import (
	"context"

	"github.com/mydisha/keirouter/backend/internal/dispatch"
)

// enabledTargets drops the targets whose model the admin disabled on its
// provider page. Listings and requests both go through it, so a disabled model
// is neither offered nor served.
func (s *Server) enabledTargets(ctx context.Context, targets []dispatch.Target) []dispatch.Target {
	disabled := map[string]map[string]bool{} // provider -> model ids, loaded once
	kept := make([]dispatch.Target, 0, len(targets))
	for _, t := range targets {
		models, ok := disabled[t.Provider]
		if !ok {
			models = map[string]bool{}
			for _, id := range s.loadDisabledModels(ctx, t.Provider) {
				models[id] = true
			}
			disabled[t.Provider] = models
		}
		if !models[t.Model] {
			kept = append(kept, t)
		}
	}
	return kept
}
