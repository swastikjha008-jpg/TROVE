FROM ghcr.io/foundry-rs/foundry:v1.7.1
USER root
RUN mkdir -p /state && chown foundry:foundry /state
USER foundry
ENTRYPOINT ["anvil", "--host", "0.0.0.0", "--state", "/state/anvil.json", "--state-interval", "5"]
