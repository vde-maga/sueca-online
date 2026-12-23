FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /sueca ./cmd/server

FROM scratch
COPY --from=build /sueca /sueca
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["/sueca"]
