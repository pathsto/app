package peso

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMarco(t *testing.T) {
	dir := t.TempDir()
	pagina := func(s string) {
		if e := os.WriteFile(filepath.Join(dir, "index.html"), []byte(s), 0600); e != nil {
			t.Fatal(e)
		}
	}
	medir := func() error { return Ejecutar([]string{"--dist", dir, "--tope-marco", "1", "--tope", "3"}) }
	texto := strings.Repeat("á", 700)
	pagina("<main>" + texto + "</main>")
	if e := medir(); e != nil {
		t.Fatal(e)
	}
	pagina(`<main><div class="gufa-navegacion"><div></div>` + texto + "</div></main>")
	if medir() == nil {
		t.Fatal("no contó navegación")
	}
	pagina("<main>" + strings.Repeat(texto, 3) + "</main>")
	if medir() == nil {
		t.Fatal("omitió tope de página")
	}
	pagina(`<meta http-equiv="refresh">` + strings.Repeat(texto, 3))
	if e := medir(); e != nil {
		t.Fatal(e)
	}
}
