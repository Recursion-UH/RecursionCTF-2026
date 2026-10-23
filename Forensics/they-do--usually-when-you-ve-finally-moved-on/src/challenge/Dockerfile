FROM alpine:3.24

ENV DEBIAN_FRONTEND=noninteractive

RUN apk update && apk add socat python3

RUN adduser -D ctf

WORKDIR /home/ctf

COPY ./chall.py /home/ctf/chall.py

RUN chown -R ctf:ctf /home/ctf
RUN chmod -R 550 /home/ctf

USER ctf

EXPOSE 1337

CMD ["socat", "TCP-LISTEN:1337,reuseaddr,fork", "EXEC:python3 /home/ctf/chall.py,stderr"]
