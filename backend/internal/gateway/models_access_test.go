package gateway

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/stretchr/testify/require"
)

func (h *e2eHarness) listModelIDs(t *testing.T, path string) []string {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, h.server.URL+path, nil)
	require.NoError(t, err)
	req.Header.Set("Authorization", "Bearer "+h.apiKey)
	resp, err := http.DefaultClient.Do(req)
	require.NoError(t, err)
	defer resp.Body.Close()
	require.Equal(t, http.StatusOK, resp.StatusCode)
	var out struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	require.NoError(t, json.NewDecoder(resp.Body).Decode(&out))
	ids := make([]string, 0, len(out.Data))
	for _, m := range out.Data {
		ids = append(ids, m.ID)
	}
	return ids
}

func TestE2E_ModelListsOnlyShowWhatTheKeyMayUse(t *testing.T) {
	h := newE2E(t, openAIUpstream())
	require.Greater(t, len(h.listModelIDs(t, "/v1/models")), 1)
	require.Greater(t, len(h.listModelIDs(t, "/v1/models/embedding")), 1)

	require.NoError(t, h.db.APIKeys().SetAllowedModels(context.Background(), h.keyID,
		[]string{"gpt-4o", "text-embedding-3-small"}))

	require.Equal(t, []string{"openai/gpt-4o"}, h.listModelIDs(t, "/v1/models"))
	require.Equal(t, []string{"openai/text-embedding-3-small"}, h.listModelIDs(t, "/v1/models/embedding"))
}
