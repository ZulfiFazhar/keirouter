package identity_test

import (
	"context"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/config"
	"github.com/mydisha/keirouter/backend/internal/crypto"
	"github.com/mydisha/keirouter/backend/internal/identity"
	"github.com/mydisha/keirouter/backend/internal/store"
)

func TestConfigurableKeyPrefix(t *testing.T) {
	ctx := context.Background()
	db, err := store.Open(ctx, config.DatabaseConfig{Driver: "sqlite", DSN: ":memory:"}, t.TempDir())
	require.NoError(t, err)
	require.NoError(t, db.Migrate(ctx))
	require.NoError(t, db.Tenants().EnsureDefault(ctx))
	t.Cleanup(func() { _ = db.Close() })
	mk, err := crypto.GenerateMasterKey()
	require.NoError(t, err)
	svc := identity.New(db.APIKeys(), crypto.NewKeyLookup(mk))
	svc.UseSettings(db.Settings())

	require.Equal(t, "kr_", svc.KeyPrefix(ctx))
	old, err := svc.Create(ctx, store.DefaultTenantID, "", "old")
	require.NoError(t, err)

	for _, bad := range []string{"", "_", "zulvis", "_zulvis_", "a b_", "a.b_", "waytoolongprefix_"} {
		require.ErrorIs(t, svc.SetKeyPrefix(ctx, bad), identity.ErrInvalidKeyPrefix, "prefix %q", bad)
	}
	require.NoError(t, svc.SetKeyPrefix(ctx, "zulvis_"))
	require.NoError(t, svc.SetKeyPrefix(ctx, "zr-"))

	issued, err := svc.Create(ctx, store.DefaultTenantID, "", "new")
	require.NoError(t, err)
	require.True(t, strings.HasPrefix(issued.Plaintext, "zr-"), issued.Plaintext)
	require.True(t, strings.HasPrefix(issued.Record.Display, "zr-"), issued.Record.Display)
	require.Equal(t, []string{"kr_", "zulvis_", "zr-"}, svc.KeyPrefixes(ctx))

	// Authentication hashes the whole key, so earlier keys keep working.
	for _, plaintext := range []string{old.Plaintext, issued.Plaintext} {
		_, err := svc.Authenticate(ctx, plaintext)
		require.NoError(t, err)
	}
}
