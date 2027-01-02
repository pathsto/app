// Package pruebaastro arma la referencia compartida por las pruebas de paridad.
package pruebaastro

import (
	"crypto/sha256"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func Armar(t *testing.T, site, destino string) {
	t.Helper()
	dir, err := filepath.Abs(site)
	if err != nil {
		t.Fatal(err)
	}
	dir, err = filepath.EvalSymlinks(dir)
	if err != nil {
		t.Fatal(err)
	}
	// Incluso con distintos outDir, Astro usa el mismo site/.astro/.prerender.
	ruta := filepath.Join(os.TempDir(), fmt.Sprintf("pathsto-astro-%x.lock", sha256.Sum256([]byte(dir))))
	liberar, err := bloquear(t.Context(), ruta)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := liberar(); err != nil {
			t.Error(err)
		}
	}()
	cmd := exec.CommandContext(t.Context(), "node", "../node_modules/astro/bin/astro.mjs", "build", "--outDir", destino)
	cmd.Dir = dir
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, out)
	}
}
