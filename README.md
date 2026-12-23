# Sueca Online

Sueca para quatro, no browser. Sem contas, sem instalação e sem rasto: entras, escolhes um nome, mandas o link aos amigos e jogas.

## Jogar

1. Abre o site e escolhe um nome.
2. **Jogar** senta-te numa mesa aberta ou abre uma, se não houver nenhuma. **Criar mesa só para amigos** abre uma mesa onde só entra quem tiver o link.
3. Partilha o link. Enquanto a mesa não enche, podes mudar de dupla.
4. Com quatro à mesa, o jogo começa sozinho.
5. Se alguém sair, o jogo acaba e a mesa volta a ficar à espera de um quarto.

Um refresh ou uma falha de rede não contam como sair. A meio do jogo, o lugar fica guardado 15 segundos se a página fechar e 60 se a rede cair; na sala de espera, 3 minutos.

## Correr

Só é preciso Go 1.26 ou mais recente. O site vai embutido no binário e não há passo de build para o frontend.

```bash
go run ./cmd/server
```

Fica em <http://localhost:8080>. Com Docker:

```bash
docker build -t sueca . && docker run --rm -p 8080:8080 sueca
```

| Variável | Por omissão | Para quê |
|---|---|---|
| `PORT` | `8080` | Porta, em todas as interfaces |
| `ADDR` | – | Morada completa, por exemplo `127.0.0.1:8080`. Tem prioridade sobre `PORT` |

As mesas vivem na memória de um processo, por isso corre **uma só instância**. Reiniciar o servidor acaba com os jogos em curso.

### Atrás de um proxy

O proxy tem de deixar passar WebSockets e manter o `Host` original, senão as ligações são recusadas. O Caddy faz isso sozinho; no nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
    access_log off;
}
```

### Como serviço onion

Corre o servidor com `ADDR=127.0.0.1:8080` e acrescenta ao `torrc`:

```
HiddenServiceDir /var/lib/tor/sueca/
HiddenServicePort 80 127.0.0.1:8080
```

A morada `.onion` fica em `/var/lib/tor/sueca/hostname`. O Tor Browser precisa de JavaScript ligado neste site.

## Privacidade

- Não há base de dados. Quando sai a última pessoa, a mesa desaparece da memória.
- O servidor não regista IPs, nomes nem mesas. O teu proxy ou alojamento pode registar: o exemplo acima desliga isso no nginx.
- Não há cookies. O nome e o lugar ficam no `sessionStorage`, que morre com o separador.
- O código da mesa vai depois do `#` do link, e os browsers nunca enviam essa parte nos pedidos HTTP.
- Não há pedidos a terceiros: tipo de letra, cartas e sons vêm todos do próprio servidor, e a Content-Security-Policy obriga a isso.
- O servidor só manda a cada jogador as suas cartas.

Isto protege a tua conta, não o teu tráfego: quem gere o servidor vê o teu IP, e sem HTTPS a rede vê tudo.

## Regras

- Ordem: Ás (11), 7 (10), Rei (4), Rainha (3), Valete (2), 6, 5, 4, 3, 2.
- O trunfo é a carta virada de quem dá, que fica com 9 na mão e a joga da mesa quando quiser. Sai quem está à direita e joga-se para a direita.
- É obrigatório assistir. O servidor recusa a renúncia.
- 61 pontos ou mais valem 1 jogo, 91 ou mais valem 2, e a bandeira (os 120 pontos) vale 4.
- Com 60 a 60 ninguém marca e a mão seguinte vale mais um jogo.
- A partida é à primeira dupla a fazer 4 jogos.
- Há 45 segundos por carta. Depois disso o servidor joga a carta legal mais barata; à terceira falta seguida, o jogador perde o lugar.

## Código

```
cmd/server          arranque
internal/engine     regras do jogo, sem rede nem relógios
internal/network    mesas, reconexão, temporizadores e WebSocket
internal/models     cartas
web/static          o site (HTML, CSS e módulos JS, sem dependências)
```

O servidor manda. A cada alteração envia a cada jogador uma fotografia completa da mesa (`STATE`), e por isso quem se religa fica logo a par. As mensagens estão em [`internal/network/api.go`](internal/network/api.go).

```bash
go test -race ./...
```

Os testes incluem partidas completas com quatro clientes WebSocket.

## Licenças

O código segue a [LICENSE](LICENSE). As letras Rammetto One, Covered By Your Grace e Sometype Mono usam a [SIL Open Font License](web/static/fonts/).
