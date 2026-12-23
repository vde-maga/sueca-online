// Package web embute o site no binário, para o servidor ser um único ficheiro.
package web

import (
	"embed"
	"io/fs"
)

//go:embed static
var files embed.FS

// Site devolve a raiz do site.
func Site() fs.FS {
	site, err := fs.Sub(files, "static")
	if err != nil {
		panic(err)
	}
	return site
}
