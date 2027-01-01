FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer fonts-crosextra-carlito fonts-crosextra-caladea \
    fonts-liberation fonts-dejavu-core ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY --chown=node:node api ./api
COPY --chown=node:node frontend/src/utils/engineeringValidity.js ./frontend/src/utils/engineeringValidity.js
COPY --chown=node:node frontend/src/utils/engineeringEntry.js ./frontend/src/utils/engineeringEntry.js
COPY --chown=node:node frontend/src/utils/engineeringTabs.js ./frontend/src/utils/engineeringTabs.js
COPY --chown=node:node frontend/src/utils/clientCommission.js ./frontend/src/utils/clientCommission.js
COPY --chown=node:node frontend/src/utils/clientName.js ./frontend/src/utils/clientName.js
COPY --chown=node:node frontend/src/utils/clientPlace.js ./frontend/src/utils/clientPlace.js
COPY --chown=node:node frontend/src/utils/cityName.js ./frontend/src/utils/cityName.js
COPY --chown=node:node frontend/src/data/municipalLimits.js ./frontend/src/data/municipalLimits.js
COPY --chown=node:node frontend/src/utils/contractText.js ./frontend/src/utils/contractText.js
COPY --chown=node:node frontend/src/utils/leadOptions.js ./frontend/src/utils/leadOptions.js
COPY --chown=node:node frontend/src/utils/signedStage.js ./frontend/src/utils/signedStage.js
COPY --chown=node:node frontend/src/utils/noteContent.js ./frontend/src/utils/noteContent.js
COPY --chown=node:node frontend/src/utils/matriculaStreets.js ./frontend/src/utils/matriculaStreets.js
COPY --chown=node:node frontend/src/utils/matriculaPlan.js ./frontend/src/utils/matriculaPlan.js
COPY --chown=node:node frontend/src/utils/photoEnhance.js ./frontend/src/utils/photoEnhance.js
COPY --chown=node:node frontend/src/utils/photoDownload.js ./frontend/src/utils/photoDownload.js
COPY --chown=node:node frontend/src/utils/photoGeometry.js ./frontend/src/utils/photoGeometry.js
COPY --chown=node:node frontend/src/utils/photoRetouch.js ./frontend/src/utils/photoRetouch.js
COPY --chown=node:node frontend/src/utils/photoSelection.js ./frontend/src/utils/photoSelection.js
COPY --chown=node:node assets ./assets
COPY --chown=node:node scripts ./scripts
USER node
ENV NODE_ENV=production
ENV LIBREOFFICE_PATH=/usr/bin/soffice
CMD ["sh", "-c", "npm run db:migrate:deploy && node api/server.js"]
