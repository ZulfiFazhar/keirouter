package gateway

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestE2E_KeyPlaygroundModels(t *testing.T) {
	h := newE2E(t, openAIUpstream())
	require.NoError(t, h.db.APIKeys().SetAllowedModels(context.Background(), h.keyID, []string{"gpt-4o"}))

	get := func(auth string) *http.Response {
		req, err := http.NewRequest(http.MethodGet, h.server.URL+"/v1/playground/models", nil)
		require.NoError(t, err)
		if auth != "" {
			req.Header.Set("Authorization", "Bearer "+auth)
		}
		resp, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		return resp
	}

	anon := get("")
	require.NoError(t, anon.Body.Close())
	require.Equal(t, http.StatusUnauthorized, anon.StatusCode)

	resp := get(h.apiKey)
	defer resp.Body.Close()
	require.Equal(t, http.StatusOK, resp.StatusCode)
	raw, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	var out struct {
		Models []playgroundModel `json:"models"`
	}
	require.NoError(t, json.Unmarshal(raw, &out))
	require.Len(t, out.Models, 1)
	require.Equal(t, "openai/gpt-4o", out.Models[0].ID)
	require.True(t, out.Models[0].Vision, "the portal needs the same controls as the dashboard")
}
