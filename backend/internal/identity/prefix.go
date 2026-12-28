package identity

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"slices"

	"github.com/mydisha/keirouter/backend/internal/crypto"
	"github.com/mydisha/keirouter/backend/internal/store"
)

const (
	keyPrefixSetting = "apikey.prefix"
	// keyPrefixHistorySetting remembers every prefix ever chosen, so leaked
	// keys issued under an earlier one are still recognized.
	keyPrefixHistorySetting = "apikey.prefix_history"
)

// keyPrefixPattern: 2 to 16 characters, starting with a letter or digit (leak
// detection needs a word boundary there) and ending in a separator.
var keyPrefixPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,14}[_-]$`)

// ErrInvalidKeyPrefix describes the accepted form of a key prefix.
var ErrInvalidKeyPrefix = errors.New("prefix must be 2-16 letters, digits, _ or -, start with a letter or digit and end with _ or -")

// UseSettings makes the key prefix configurable. Without it every key uses
// crypto.KeyPrefix.
func (s *Service) UseSettings(settings *store.SettingsRepo) { s.settings = settings }

// KeyPrefix is the prefix new keys are issued with.
func (s *Service) KeyPrefix(ctx context.Context) string {
	if s.settings != nil {
		if v, err := s.settings.Get(ctx, keyPrefixSetting); err == nil && keyPrefixPattern.MatchString(v) {
			return v
		}
	}
	return crypto.KeyPrefix
}

// KeyPrefixes lists every prefix keys may have been issued with, the built-in
// one first.
func (s *Service) KeyPrefixes(ctx context.Context) []string {
	out := []string{crypto.KeyPrefix}
	if s.settings == nil {
		return out
	}
	var history []string
	if raw, err := s.settings.Get(ctx, keyPrefixHistorySetting); err == nil {
		_ = json.Unmarshal([]byte(raw), &history)
	}
	for _, p := range append(history, s.KeyPrefix(ctx)) {
		if !slices.Contains(out, p) {
			out = append(out, p)
		}
	}
	return out
}

// SetKeyPrefix changes the prefix of keys issued from now on. Existing keys are
// authenticated by their hash and keep working.
func (s *Service) SetKeyPrefix(ctx context.Context, prefix string) error {
	if !keyPrefixPattern.MatchString(prefix) {
		return ErrInvalidKeyPrefix
	}
	if s.settings == nil {
		return errors.New("identity: settings store not configured")
	}
	history := s.KeyPrefixes(ctx)
	if !slices.Contains(history, prefix) {
		history = append(history, prefix)
	}
	raw, err := json.Marshal(history)
	if err != nil {
		return err
	}
	// History first: a prefix must never be in use without being remembered.
	if err := s.settings.Set(ctx, keyPrefixHistorySetting, string(raw)); err != nil {
		return err
	}
	return s.settings.Set(ctx, keyPrefixSetting, prefix)
}
