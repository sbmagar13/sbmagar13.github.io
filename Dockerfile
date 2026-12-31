# sagarbudhathoki.com as a container image: the static export in out/
# behind nginx, and nothing else. out/ must exist before this builds, so
# run the export first (npm run build). The deploy workflow in
# .github/workflows/deploy.yml builds this image on every push to main,
# for linux/amd64 and linux/arm64, and pushes it to
# ghcr.io/sbmagar13/sagarbudhathoki.com with the tags latest and the
# short commit sha. There is no RUN step: the image is a copy, so the
# build needs no network beyond pulling the base.
FROM nginxinc/nginx-unprivileged:1.27-alpine

LABEL org.opencontainers.image.source="https://github.com/sbmagar13/sbmagar13.github.io" \
      org.opencontainers.image.url="https://sagarbudhathoki.com" \
      org.opencontainers.image.title="sagarbudhathoki.com" \
      org.opencontainers.image.description="The personal site of Sagar Budhathoki, the same static export GitHub Pages serves, behind nginx as a non-root user."

# Only the server block is ours. The main nginx.conf stays as the base
# image ships it: user 101, pid file and caches under /tmp, port 8080.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY out/ /usr/share/nginx/html/

EXPOSE 8080

# busybox wget ships with Alpine. A 200 from the home page means healthy.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
