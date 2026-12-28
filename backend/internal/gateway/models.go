package gateway

import (
	"context"
	"maps"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/mydisha/keirouter/backend/internal/capability"
	"github.com/mydisha/keirouter/backend/internal/connectors"
	"github.com/mydisha/keirouter/backend/internal/core"
	"github.com/mydisha/keirouter/backend/internal/dispatch"
	"github.com/mydisha/keirouter/backend/internal/store"
)

// modelEntry is one entry in a /v1/models listing, in the OpenAI shape plus
// KeiRouter extensions (provider, kind, dimensions).
type modelEntry struct {
	ID               string                      `json:"id"`
	Object           string                      `json:"object"`
	OwnedBy          string                      `json:"owned_by"`
	Provider         string                      `json:"provider,omitempty"`
	Kind             string                      `json:"kind,omitempty"`
	Name             string                      `json:"name,omitempty"`
	Dimensions       int                         `json:"dimensions,omitempty"`
	PriceUSD         float64                     `json:"price_per_request_usd,omitempty"`
	Capabilities     *modelCapabilities          `json:"capabilities,omitempty"`
	CapabilitySource capability.CapabilitySource `json:"capability_source,omitempty"`
}

// handleListModels reports targetable models: the tenant's chains (as virtual
// models) plus every catalogued LLM model in provider/model form. This lets a
// client discover what it can pass in the `model` field.
func (s *Server) handleListModels(w http.ResponseWriter, r *http.Request) {
	key, _ := authedKey(r.Context())
	data, err := s.restrictToKey(r.Context(), key, s.targetableModels(r.Context(), tenantOf(key)))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "model access check failed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"object": "list", "data": data})
}

// restrictToKey drops the entries a request from this key would refuse: disabled
// models, and models outside the key's restrictions.
func (s *Server) restrictToKey(ctx context.Context, key store.APIKey, data []modelEntry) ([]modelEntry, error) {
	allowed, err := s.identity.Keys().GetAllowedModels(ctx, key.ID)
	if err != nil {
		return nil, err
	}
	kept := make([]modelEntry, 0, len(data))
	for _, entry := range data {
		// Resolve like a real request: a chain is usable if any target is.
		resolved, err := resolveTargets(ctx, s.chains, s.aliases, s.latencyReader(), tenantOf(key), entry.ID)
		if err != nil {
			continue
		}
		targets := s.enabledTargets(ctx, resolved.Targets)
		if len(allowed) > 0 {
			targets = slices.DeleteFunc(targets, func(t dispatch.Target) bool { return !modelMatchesAny(t.Model, allowed) })
		}
		if len(targets) > 0 {
			kept = append(kept, entry)
		}
	}
	return kept, nil
}

// targetableModels lists the chains and the connected providers' models a
// tenant can put in a request's `model` field.
func (s *Server) targetableModels(ctx context.Context, tenantID string) []modelEntry {
	data := make([]modelEntry, 0, 64)
	seen := make(map[string]struct{}, 64)
	usableProviders := s.usableModelProviders(ctx, tenantID)

	// Chains are exposed as "combo" models, matching the upstream convention:
	// a combo chains multiple providers with auto-fallback and is callable by
	// its bare name (and via the chain: prefix). owned_by:"combo" lets client
	// tools surface them distinctly from single-provider models.
	chains, err := s.chains.ListByTenant(ctx, tenantID)
	if err == nil {
		for _, c := range chains {
			data = appendModelEntry(data, seen, modelEntry{
				ID: c.Name, Object: "model", OwnedBy: "combo", Kind: string(core.ServiceLLM), Name: c.Name,
			})
		}
	}

	// Static catalog models for providers the tenant has connected. Without this
	// gate, discovery advertises provider/model ids that the dispatcher will later
	// reject with "no accounts configured".
	for _, pm := range connectors.ModelsByKind(core.ServiceLLM) {
		if !usableProviders[pm.Provider] {
			continue
		}
		caps, source := capabilityPayload(pm.Provider, pm.Model.ID, core.ServiceLLM)
		data = appendModelEntry(data, seen, modelEntry{
			ID:           pm.Provider + "/" + pm.Model.ID,
			Object:       "model",
			OwnedBy:      pm.Provider,
			Provider:     pm.Provider,
			Kind:         string(core.ServiceLLM),
			Name:         pm.Model.Name,
			Capabilities: &caps, CapabilitySource: source,
		})
	}

	// Live model discovery: for providers with a LiveModelSource and connected
	// accounts, fetch the live catalog and merge (live models supplement, not
	// replace, the static catalog).
	liveModels := s.fetchLiveModels(ctx, tenantID)
	// Sorted so the listing keeps the same order between requests.
	for _, provider := range slices.Sorted(maps.Keys(liveModels)) {
		if !usableProviders[provider] {
			continue
		}
		for _, lm := range liveModels[provider] {
			// The cached slice is shared, so default the kind on the copy.
			if lm.Kind == "" {
				lm.Kind = core.ServiceLLM
			}
			caps, source := capabilityPayload(provider, lm.ID, lm.Kind)
			data = appendModelEntry(data, seen, modelEntry{
				ID:           provider + "/" + lm.ID,
				Object:       "model",
				OwnedBy:      provider,
				Provider:     provider,
				Kind:         string(lm.Kind),
				Name:         lm.Name,
				Capabilities: &caps, CapabilitySource: source,
			})
		}
	}

	return data
}

// handleListModelsByKind serves GET /v1/models/{kind}: it lists every model of
// the requested service kind (llm, embedding, image, stt, tts, search, fetch)
// across the provider catalog, plus a special "chains" view.
func (s *Server) handleListModelsByKind(w http.ResponseWriter, r *http.Request) {
	kindParam := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "kind")))

	// "chains" is a convenience view of the tenant's routing chains.
	if kindParam == "chains" {
		s.handleListModels(w, r)
		return
	}

	kind := core.ServiceKind(kindParam)
	if !core.ValidServiceKind(kind) {
		writeError(w, http.StatusBadRequest, "unknown model kind: "+kindParam)
		return
	}

	pairs := connectors.ModelsByKind(kind)
	data := make([]modelEntry, 0, len(pairs))
	seen := make(map[string]struct{}, len(pairs))
	key, _ := authedKey(r.Context())
	usableProviders := s.usableModelProviders(r.Context(), tenantOf(key))
	for _, pm := range pairs {
		if !usableProviders[pm.Provider] {
			continue
		}
		caps, source := capabilityPayload(pm.Provider, pm.Model.ID, pm.Model.Kind)
		data = appendModelEntry(data, seen, modelEntry{
			ID:           pm.Provider + "/" + pm.Model.ID,
			Object:       "model",
			OwnedBy:      pm.Provider,
			Provider:     pm.Provider,
			Kind:         string(pm.Model.Kind),
			Name:         pm.Model.Name,
			Dimensions:   pm.Model.Dimensions,
			PriceUSD:     float64(s.loadMediaPrices(r.Context(), pm.Provider)[pm.Model.ID]) / 1e9,
			Capabilities: &caps, CapabilitySource: source,
		})
	}
	data, err := s.restrictToKey(r.Context(), key, data)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "model access check failed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"object": "list", "kind": kindParam, "data": data})
}

// discoveryWait bounds how long a model listing waits for upstreams on a cold
// cache. A slower provider keeps fetching and appears on the next listing.
const discoveryWait = 5 * time.Second

// fetchLiveModels asks every connected provider that can list its models for
// them, concurrently. It shares the provider page's cache, keyed by account.
func (s *Server) fetchLiveModels(ctx context.Context, tenantID string) map[string][]connectors.ModelSpec {
	if s.accounts == nil || s.vault == nil {
		return nil
	}
	accs, err := s.accounts.ListByTenant(ctx, tenantID)
	if err != nil {
		return nil
	}

	// First usable account per provider.
	chosen := map[string]store.Account{}
	for _, a := range accs {
		if _, ok := chosen[a.Provider]; !ok && !a.Disabled && !a.NeedsReconnect {
			chosen[a.Provider] = a
		}
	}

	var (
		mu     sync.Mutex
		wg     sync.WaitGroup
		result = map[string][]connectors.ModelSpec{}
	)
	for provider, acc := range chosen {
		src := connectors.GetLiveModelSource(provider)
		if src == nil {
			continue
		}
		creds, err := s.vault.Open(acc)
		if err != nil {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			key := provider + "\x00" + acc.ID + "\x00" + acc.UpdatedAt.String()
			models, _ := s.liveModels.list(s.accountEgressContext(ctx, acc), key, false, discoveryWait, func(ctx context.Context) ([]connectors.ModelSpec, error) {
				ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
				defer cancel()
				return src.ListModels(ctx, creds)
			})
			if len(models) == 0 {
				return
			}
			mu.Lock()
			defer mu.Unlock()
			result[provider] = models
		}()
	}
	wg.Wait()
	return result
}

func (s *Server) usableModelProviders(ctx context.Context, tenantID string) map[string]bool {
	usable := map[string]bool{}
	if s.accounts == nil {
		return usable
	}
	accs, err := s.accounts.ListByTenant(ctx, tenantID)
	if err != nil {
		return usable
	}
	for _, acc := range accs {
		if acc.Provider == "" || acc.Disabled || acc.NeedsReconnect {
			continue
		}
		usable[acc.Provider] = true
	}
	return usable
}

func appendModelEntry(data []modelEntry, seen map[string]struct{}, entry modelEntry) []modelEntry {
	if entry.ID == "" {
		return data
	}
	if _, ok := seen[entry.ID]; ok {
		return data
	}
	seen[entry.ID] = struct{}{}
	return append(data, entry)
}

// handleModelInfo serves GET /v1/models/info?id=<provider/model>: it returns
// metadata for a single model (kind, dimensions, provider, name).
func (s *Server) handleModelInfo(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.URL.Query().Get("id"))
	if id == "" {
		writeError(w, http.StatusBadRequest, "id query parameter is required")
		return
	}

	provider, model, ok := strings.Cut(id, "/")
	if !ok || provider == "" || model == "" {
		writeError(w, http.StatusBadRequest, "id must be in provider/model form")
		return
	}
	key, _ := authedKey(r.Context())
	if !s.usableModelProviders(r.Context(), tenantOf(key))[provider] {
		writeError(w, http.StatusNotFound, "unknown model: "+id)
		return
	}

	spec, found := connectors.FindModel(provider, model)
	if !found {
		writeError(w, http.StatusNotFound, "unknown model: "+id)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"id":         id,
		"provider":   provider,
		"model":      spec.ID,
		"name":       spec.Name,
		"kind":       string(spec.Kind),
		"dimensions": spec.Dimensions,
	})
}
