//go:build !darwin && !linux

package armar

import "os"

// En plataformas sin intercambio, fallar antes de retirar el árbol anterior.
func intercambiar(origen, destino string) error {
	return os.Rename(origen, destino)
}
