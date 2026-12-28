package gateway

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/store"
)

func TestE2E_PaidVideoJobCanBePolledAfterTheBudgetIsSpent(t *testing.T) {
	h := newE2E(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodPost {
			fmt.Fprint(w, `{"request_id":"job-1","status":"pending"}`)
			return
		}
		fmt.Fprint(w, `{"status":"done","video":{"url":"https://example.test/v.mp4"}}`)
	})
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/video-1","price_usd":0.5}`))
	require.NoError(t, h.db.Budgets().Create(context.Background(), store.Budget{
		ID: "b1", TenantID: store.DefaultTenantID, ScopeKind: store.ScopeAPIKey, ScopeID: h.keyID,
		LimitMicros: 100_000, Period: "monthly", HardCutoff: true,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}))
	body := `{"model":"openai/video-1","prompt":"a cat"}`

	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/videos/generations", body))
	require.NotEqual(t, http.StatusOK, h.mediaCall(t, "/v1/videos/generations", body), "the budget is spent")

	req := httptest.NewRequest(http.MethodGet, "/v1/videos/job-1?model=openai/video-1&account_id=acc-test", nil)
	req.Header.Set("Authorization", "Bearer "+h.apiKey)
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
	require.Contains(t, rec.Body.String(), "v.mp4")
}
