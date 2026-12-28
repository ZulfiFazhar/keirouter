package gateway

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/auth"
	"github.com/mydisha/keirouter/backend/internal/config"
	"github.com/mydisha/keirouter/backend/internal/store"
)

// Deleting the hash would let an import replace the password without knowing
// it: the next start seeds the public default again.
func TestForeignImportOverwriteKeepsCustomPassword(t *testing.T) {
	ctx := context.Background()
	db, err := store.Open(ctx, config.DatabaseConfig{Driver: "sqlite", DSN: ":memory:"}, t.TempDir())
	require.NoError(t, err)
	require.NoError(t, db.Migrate(ctx))
	t.Cleanup(func() { _ = db.Close() })

	cfg := config.Default()
	authSvc := auth.New(db.Settings(), cfg.Security.JWTSecret, cfg.Security.SessionTTL)
	require.NoError(t, authSvc.SetPassword(ctx, "custom-secret"))
	s := New(Deps{Config: cfg, Auth: authSvc, DB: db, Settings: db.Settings()})

	for _, mode := range []string{"overwrite", "wipe"} {
		s.delete9routerRows(ctx, n9routerImportOptions{Mode: mode, Settings: true}, &foreignImportResult{})

		ok, err := authSvc.VerifyPassword(ctx, "custom-secret")
		require.NoError(t, err, mode)
		require.True(t, ok, mode)
	}
}
