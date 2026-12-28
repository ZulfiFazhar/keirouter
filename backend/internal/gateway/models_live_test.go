package gateway

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/connectors"
	"github.com/mydisha/keirouter/backend/internal/core"
	"github.com/mydisha/keirouter/backend/internal/store"
	"github.com/mydisha/keirouter/backend/internal/vault"
)

// Providers without chat models in the static catalog (OpenRouter, custom
// endpoints) reach /v1/models and the playground only through live discovery.
func TestTargetableModelsIncludesLiveDiscoveredModels(t *testing.T) {
	ctx := context.Background()
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"data":[{"id":"acme/live-only-model"}]}`))
	}))
	t.Cleanup(upstream.Close)

	// A dynamic provider gets its discovery source without the app registry.
	provider := connectors.CustomOpenAIPrefix + "live-test"
	connectors.RegisterDynamicProvider(connectors.DynamicProvider{
		ID: provider, DisplayName: "Live Test", Alias: provider, Dialect: core.DialectOpenAI, BaseURL: upstream.URL,
	})
	t.Cleanup(func() { connectors.UnregisterDynamicProvider(provider) })

	s, db := newCustomProviderTestServer(t)
	s.liveModels = newLiveModelCache()
	s.chains = db.Chains()

	acc := store.Account{ID: "a1", TenantID: adminTenant, Provider: provider, Label: "L", AuthKind: "api_key"}
	require.NoError(t, s.vault.Seal(&acc, vault.NewSecret{APIKey: "k"}))
	require.NoError(t, db.Accounts().Create(ctx, acc))

	var found *modelEntry
	for _, e := range s.targetableModels(ctx, adminTenant) {
		if e.ID == provider+"/acme/live-only-model" {
			found = &e
		}
	}
	require.NotNil(t, found, "live model must be listed")
	require.Equal(t, "llm", found.Kind, "the playground only lists llm entries")
}
