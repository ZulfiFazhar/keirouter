package gateway

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/store"
)

func mediaUpstream() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/embeddings":
			fmt.Fprint(w, `{"object":"list","model":"text-embedding-3-small","data":[{"object":"embedding","index":0,"embedding":[0.1]}],"usage":{"prompt_tokens":7,"total_tokens":7}}`)
		case "/images/generations":
			fmt.Fprint(w, `{"created":1,"data":[{"url":"https://example.test/a.png"}]}`)
		default:
			http.Error(w, "not found", http.StatusNotFound)
		}
	}
}

func (h *e2eHarness) usage(t *testing.T) store.Summary {
	t.Helper()
	s, err := h.db.Usage().SummarizeByKey(context.Background(), h.keyID, time.Now().Add(-time.Hour))
	require.NoError(t, err)
	return s
}

func (h *e2eHarness) mediaCall(t *testing.T, path, body string) int {
	t.Helper()
	resp := h.post(t, path, body, h.apiKey)
	require.NoError(t, resp.Body.Close())
	return resp.StatusCode
}

func TestE2E_MediaRequestsAreRecordedAgainstTheKey(t *testing.T) {
	h := newE2E(t, mediaUpstream())

	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/embeddings", `{"model":"openai/text-embedding-3-small","input":"hi"}`))
	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/images/generations", `{"model":"openai/gpt-image-1","prompt":"a cat"}`))

	got := h.usage(t)
	require.EqualValues(t, 2, got.TotalRequests)
	require.EqualValues(t, 2, got.SuccessCount)
	require.EqualValues(t, 7, got.PromptTokens)
}

func TestE2E_MediaFailureIsRecorded(t *testing.T) {
	h := newE2E(t, func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, `{"error":{"message":"bad"}}`, http.StatusBadRequest)
	})

	require.NotEqual(t, http.StatusOK, h.mediaCall(t, "/v1/embeddings", `{"model":"openai/text-embedding-3-small","input":"hi"}`))

	got := h.usage(t)
	require.EqualValues(t, 1, got.TotalRequests)
	require.EqualValues(t, 1, got.FailureCount)
}

func TestE2E_MediaUsageCountsTowardTokenBudget(t *testing.T) {
	h := newE2E(t, mediaUpstream())
	require.NoError(t, h.db.Budgets().Create(context.Background(), store.Budget{
		ID: "b1", TenantID: store.DefaultTenantID, ScopeKind: store.ScopeAPIKey, ScopeID: h.keyID,
		LimitTokens: 5, Period: "monthly", HardCutoff: true,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}))
	body := `{"model":"openai/text-embedding-3-small","input":"hi"}`

	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/embeddings", body))
	require.NotEqual(t, http.StatusOK, h.mediaCall(t, "/v1/embeddings", body), "the budget is already spent")
}
