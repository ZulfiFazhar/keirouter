package pii

import "testing"

func TestCustomKeyPrefixIsDetected(t *testing.T) {
	SetKeyPrefixes([]string{"kr_", "zulvis_"})
	t.Cleanup(func() { SetKeyPrefixes(nil) })

	for _, key := range []string{
		"zulvis_AbC1dEf2GhI3jKl4MnO5pQr6StU7vWx8",
		"kr_AbC1dEf2GhI3jKl4MnO5pQr6StU7vWx8",
	} {
		got := Recognize("use "+key+" here", nil, 0.5)
		if len(got) != 1 || got[0].Entity != EntityAPIKey || got[0].Text != key {
			t.Errorf("Recognize(%q) = %+v, want one API key match", key, got)
		}
	}
}
