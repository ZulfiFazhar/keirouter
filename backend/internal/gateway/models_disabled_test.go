package gateway

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestE2E_DisabledModelIsHiddenAndRefused(t *testing.T) {
	h := newE2E(t, openAIUpstream())
	h.gateway.settings = h.db.Settings()
	require.NoError(t, h.gateway.saveDisabledModels(context.Background(), "openai",
		[]string{"gpt-4o", "text-embedding-3-small"}))

	require.NotContains(t, h.listModelIDs(t, "/v1/models"), "openai/gpt-4o")
	require.NotContains(t, h.listModelIDs(t, "/v1/models/embedding"), "openai/text-embedding-3-small")
	require.Contains(t, h.listModelIDs(t, "/v1/models"), "openai/gpt-4o-mini")

	require.Equal(t, http.StatusForbidden,
		h.mediaCall(t, "/v1/chat/completions", `{"model":"openai/gpt-4o","messages":[{"role":"user","content":"hi"}]}`))
	require.Equal(t, http.StatusForbidden,
		h.mediaCall(t, "/v1/embeddings", `{"model":"openai/text-embedding-3-small","input":"hi"}`))

	// The dashboard playground builds its own list.
	rec := httptest.NewRecorder()
	h.gateway.handlePlaygroundModels(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	require.Contains(t, rec.Body.String(), `"openai/gpt-4o-mini"`)
	require.NotContains(t, rec.Body.String(), `"openai/gpt-4o"`)
}
