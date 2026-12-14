FROM alpine:3.21
RUN apk add --no-cache bash coreutils tar gzip
WORKDIR /lab
COPY preparar.sh check.sh probar.sh ./
RUN chmod +x *.sh && adduser -D rosa
CMD ["bash"]
