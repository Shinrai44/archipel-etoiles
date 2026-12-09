(function () {
    'use strict';

    const CAMP = {
        lat: 5.350556,
        lng: -3.795333,
        label: 'Camp',
        markerTitle: "Camp scout 2026 — L'Archipel des Étoiles",
        markerAlt: "Marqueur du camp scout 2026 à M'Batto Bouaké"
    };

    const GOLDEN = {
        lat: 5.396861,
        lng: -3.895778,
        label: 'Terrain Golden',
        markerTitle: 'Terrain Golden — Cité Performer A.',
        markerAlt: 'Marqueur du Terrain Golden, point de rassemblement'
    };

    const ROUTE_URL = 'data/route-terrain-golden-camp.geojson';
    const LEAFLET_CSS_URL = 'vendor/leaflet/1.9.4/leaflet.css';
    const LEAFLET_JS_URL = 'vendor/leaflet/1.9.4/leaflet.js';
    const MAP_LOAD_TIMEOUT_MS = 15000;
    const GEOLOCATION_TIMEOUT_MS = 12000;
    const MAX_ROUTE_ENDPOINT_OFFSET_METERS = 100;

    const GOOGLE_MAPS = {
        camp: 'https://www.google.com/maps?q=5.350556,-3.795333',
        golden: 'https://www.google.com/maps?q=5.396861,-3.895778',
        directionsCamp: 'https://www.google.com/maps/dir/?api=1&destination=5.350556,-3.795333&travelmode=driving'
    };

    let map = null;
    let routeGroup = null;
    let routeVisible = true;
    let userMarker = null;
    let mapLoadStarted = false;
    let geolocationInProgress = false;
    let tileErrorCount = 0;
    let tileErrorReported = false;
    let popupOpener = null;
    let focusMarkerAfterPopupClose = false;
    let activePopup = null;
    let popupIdCounter = 0;
    let elements = null;

    function init() {
        elements = {
            section: document.getElementById('maps'),
            map: document.getElementById('camp-map'),
            loading: document.getElementById('map-loading'),
            hint: document.getElementById('map-hint'),
            status: document.getElementById('map-status'),
            toggleRoute: document.getElementById('toggle-route'),
            locate: document.getElementById('locate-user'),
            locateHelp: document.getElementById('map-locate-help'),
            userRoute: document.getElementById('map-user-route'),
            userRouteLink: document.getElementById('map-user-route-link'),
            routeDetails: document.getElementById('map-route-details'),
            routeLegend: document.getElementById('map-route-legend')
        };

        if (!elements.map) {
            return;
        }

        if (elements.toggleRoute) {
            elements.toggleRoute.addEventListener('click', toggleRoute);
        }

        if (elements.locate) {
            elements.locate.addEventListener('click', requestGeolocation);
        }

        observeMapSection();
    }

    function observeMapSection() {
        const observedElement = elements.section || elements.map;

        if (!('IntersectionObserver' in window)) {
            loadMap();
            return;
        }

        const observer = new IntersectionObserver(function (entries) {
            const isApproaching = entries.some(function (entry) {
                return entry.isIntersecting;
            });

            if (isApproaching) {
                observer.disconnect();
                loadMap();
            }
        }, {
            rootMargin: '400px 0px',
            threshold: 0
        });

        observer.observe(observedElement);
    }

    function loadMap() {
        if (mapLoadStarted) {
            return;
        }

        mapLoadStarted = true;
        elements.map.setAttribute('aria-busy', 'true');

        const assets = Promise.all([
            loadStylesheet(LEAFLET_CSS_URL),
            loadScript(LEAFLET_JS_URL)
        ]);

        withTimeout(assets, MAP_LOAD_TIMEOUT_MS, 'Le chargement de la carte a expiré.').then(function () {
            if (!window.L || typeof window.L.map !== 'function') {
                throw new Error('Leaflet est indisponible.');
            }

            initializeMap();
        }).catch(function () {
            showMapError("La carte interactive n'a pas pu être chargée. Vérifiez votre connexion puis rechargez la page. Les coordonnées et les liens Google Maps restent disponibles ci-dessus.");
        });
    }

    function loadStylesheet(href) {
        return new Promise(function (resolve, reject) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.setAttribute('data-archipel-map', 'leaflet-css');
            link.addEventListener('load', resolve, { once: true });
            link.addEventListener('error', function () {
                reject(new Error('La feuille de style Leaflet est indisponible.'));
            }, { once: true });
            document.head.appendChild(link);
        });
    }

    function loadScript(src) {
        return new Promise(function (resolve, reject) {
            if (window.L && typeof window.L.map === 'function') {
                resolve();
                return;
            }

            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.setAttribute('data-archipel-map', 'leaflet-js');
            script.addEventListener('load', resolve, { once: true });
            script.addEventListener('error', function () {
                reject(new Error('Le script Leaflet est indisponible.'));
            }, { once: true });
            document.head.appendChild(script);
        });
    }

    function withTimeout(promise, delay, message) {
        return new Promise(function (resolve, reject) {
            const timer = window.setTimeout(function () {
                reject(new Error(message));
            }, delay);

            promise.then(function (value) {
                window.clearTimeout(timer);
                resolve(value);
            }, function (error) {
                window.clearTimeout(timer);
                reject(error);
            });
        });
    }

    function initializeMap() {
        try {
            const reduceMotion = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            map = window.L.map(elements.map, {
                zoomControl: false,
                scrollWheelZoom: false,
                attributionControl: true,
                keyboard: true,
                minZoom: 5,
                maxZoom: 19,
                zoomSnap: 1,
                fadeAnimation: !reduceMotion,
                zoomAnimation: !reduceMotion,
                markerZoomAnimation: !reduceMotion
            });

            window.L.control.zoom({ position: 'topright' }).addTo(map);

            if (map.attributionControl) {
                map.attributionControl.setPrefix(
                    '<a href="https://leafletjs.com" title="A JavaScript library for interactive maps" target="_blank" rel="noopener noreferrer">Leaflet</a>'
                );
            }

            const tiles = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
            });

            tiles.on('tileerror', handleTileError);
            tiles.addTo(map);

            map.on('popupopen', localizePopupCloseButton);
            map.on('popupopen', handlePopupOpen);
            map.on('popupclose', handlePopupClose);
            map.on('resize', handleMapResize);
            elements.map.addEventListener('click', handlePopupCloseButtonClick, true);
            elements.map.addEventListener('keydown', handlePopupCloseButtonKeydown, true);
            document.addEventListener('keydown', handlePopupEscape, true);

            addLocationMarkers();

            const markerBounds = window.L.latLngBounds(
                [GOLDEN.lat, GOLDEN.lng],
                [CAMP.lat, CAMP.lng]
            );

            map.fitBounds(markerBounds, {
                padding: [70, 70],
                maxZoom: 13,
                animate: false
            });

            localizeZoomControls();

            if (elements.loading) {
                elements.loading.hidden = true;
            }

            elements.map.classList.add('is-ready');
            elements.map.removeAttribute('aria-busy');

            if (elements.locate) {
                elements.locate.hidden = false;
            }

            if (elements.locateHelp) {
                elements.locateHelp.hidden = false;
            }

            window.requestAnimationFrame(function () {
                if (map) {
                    map.invalidateSize();
                }
            });

            loadRoute();
        } catch (error) {
            showMapError("La carte interactive n'a pas pu être initialisée. Les coordonnées et les liens Google Maps restent disponibles ci-dessus.");
        }
    }

    function localizeZoomControls() {
        const zoomIn = elements.map.querySelector('.leaflet-control-zoom-in');
        const zoomOut = elements.map.querySelector('.leaflet-control-zoom-out');

        if (zoomIn) {
            zoomIn.setAttribute('aria-label', 'Zoomer');
            zoomIn.setAttribute('title', 'Zoomer');
        }

        if (zoomOut) {
            zoomOut.setAttribute('aria-label', 'Dézoomer');
            zoomOut.setAttribute('title', 'Dézoomer');
        }
    }

    function localizePopupCloseButton(event) {
        const popupElement = event &&
            event.popup &&
            typeof event.popup.getElement === 'function' ?
            event.popup.getElement() : null;
        const closeButton = popupElement ?
            popupElement.querySelector('.leaflet-popup-close-button') :
            elements.map.querySelector('.leaflet-popup-close-button');

        if (closeButton) {
            closeButton.setAttribute('aria-label', 'Fermer la fenêtre');
            closeButton.setAttribute('title', 'Fermer la fenêtre');
        }
    }

    function getPopupMaxWidth() {
        if (!map) {
            return 300;
        }

        return Math.floor(Math.max(160, Math.min(300, map.getSize().x - 70)));
    }

    function getPopupAutoPanPaddingTopLeft() {
        if (map && map.getSize().x < 410) {
            return [12, 80];
        }

        return [12, 20];
    }

    function applyPopupLayoutOptions(popup) {
        if (!popup) {
            return;
        }

        popup.options.maxWidth = getPopupMaxWidth();
        popup.options.minWidth = 160;
        popup.options.autoPanPadding = [12, 12];
        popup.options.autoPanPaddingTopLeft = getPopupAutoPanPaddingTopLeft();
        popup.options.autoPanPaddingBottomRight = [12, 12];
        popup.update();
    }

    function handleMapResize() {
        if (!popupOpener ||
            typeof popupOpener.isPopupOpen !== 'function' ||
            !popupOpener.isPopupOpen() ||
            typeof popupOpener.getPopup !== 'function') {
            return;
        }

        applyPopupLayoutOptions(popupOpener.getPopup());
    }

    function isMarkerActivationKey(event) {
        return event.key === 'Enter' ||
            event.key === ' ' ||
            event.key === 'Spacebar' ||
            event.keyCode === 13 ||
            event.keyCode === 32;
    }

    function bindMarkerKeyboard(marker) {
        const markerElement = marker.getElement();

        if (!markerElement || markerElement.dataset.archipelMapKeyboard === 'true') {
            return;
        }

        markerElement.dataset.archipelMapKeyboard = 'true';

        markerElement.addEventListener('keydown', function (event) {
            if (!isMarkerActivationKey(event)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            if (event.repeat || marker.isPopupOpen()) {
                return;
            }

            marker.openPopup();
        });

        markerElement.addEventListener('keypress', function (event) {
            if (!isMarkerActivationKey(event)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
        });
    }

    function getPopupElement(popup) {
        if (!popup || typeof popup.getElement !== 'function') {
            return null;
        }

        const element = popup.getElement();
        return element && document.contains(element) ? element : null;
    }

    function ensurePopupId(popupElement) {
        if (!popupElement.id) {
            popupIdCounter += 1;
            popupElement.id = 'archipel-map-popup-' + popupIdCounter;
        }

        return popupElement.id;
    }

    function getPopupContentElement(popupElement) {
        return popupElement ? popupElement.querySelector('.leaflet-popup-content') : null;
    }

    function getPopupTitleElement(popupElement) {
        const content = getPopupContentElement(popupElement);

        if (!content) {
            return null;
        }

        return content.querySelector('p:first-of-type strong') ||
            content.querySelector('strong');
    }

    function getPopupDescriptionElement(popupElement) {
        const content = getPopupContentElement(popupElement);

        if (!content) {
            return null;
        }

        const paragraphs = content.querySelectorAll('p');

        if (paragraphs.length < 2) {
            return null;
        }

        const candidate = paragraphs[1];

        if (!candidate ||
            !candidate.textContent.trim() ||
            candidate.querySelector('a, button, input, select, textarea')) {
            return null;
        }

        return candidate;
    }

    function getMarkerLabel(marker) {
        if (!marker || typeof marker.getElement !== 'function') {
            return '';
        }

        const markerElement = marker.getElement();

        if (!markerElement) {
            return '';
        }

        return markerElement.getAttribute('aria-label') ||
            markerElement.getAttribute('title') ||
            '';
    }

    function configurePopupSemantics(popup, marker) {
        const popupElement = getPopupElement(popup);

        if (!popupElement) {
            return null;
        }

        const popupId = ensurePopupId(popupElement);
        const titleElement = getPopupTitleElement(popupElement);
        const descriptionElement = getPopupDescriptionElement(popupElement);

        popupElement.setAttribute('role', 'dialog');
        popupElement.setAttribute('aria-modal', 'false');
        popupElement.setAttribute('tabindex', '-1');

        if (titleElement) {
            titleElement.id = popupId + '-title';
            popupElement.setAttribute('aria-labelledby', titleElement.id);
            popupElement.removeAttribute('aria-label');
        } else {
            const fallbackLabel = getMarkerLabel(marker);

            popupElement.removeAttribute('aria-labelledby');

            if (fallbackLabel) {
                popupElement.setAttribute('aria-label', fallbackLabel);
            } else {
                popupElement.removeAttribute('aria-label');
            }
        }

        if (descriptionElement) {
            descriptionElement.id = popupId + '-description';
            popupElement.setAttribute('aria-describedby', descriptionElement.id);
        } else {
            popupElement.removeAttribute('aria-describedby');
        }

        return {
            element: popupElement,
            id: popupId
        };
    }

    function setMarkerPopupAttributes(marker, isOpen, popupId) {
        if (!marker || typeof marker.getElement !== 'function') {
            return;
        }

        const markerElement = marker.getElement();

        if (!markerElement) {
            return;
        }

        markerElement.setAttribute('aria-haspopup', 'dialog');
        markerElement.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

        if (isOpen && popupId) {
            markerElement.setAttribute('aria-controls', popupId);
        } else {
            markerElement.removeAttribute('aria-controls');
        }
    }

    function initializeMarkerPopupSemantics(marker) {
        if (!marker) {
            return;
        }

        const isOpen = typeof marker.isPopupOpen === 'function' && marker.isPopupOpen();
        let popupId = null;

        if (isOpen && typeof marker.getPopup === 'function') {
            const popupElement = getPopupElement(marker.getPopup());

            if (popupElement) {
                popupId = ensurePopupId(popupElement);
            }
        }

        setMarkerPopupAttributes(marker, isOpen, popupId);
    }

    function focusPopupElement(popupElement, markerElement) {
        if (!popupElement) {
            return;
        }

        const applyFocus = function () {
            if (!document.contains(popupElement)) {
                return false;
            }

            try {
                popupElement.focus({ preventScroll: true });
            } catch (error) {
                popupElement.focus();
            }

            return document.activeElement === popupElement;
        };

        if (applyFocus()) {
            return;
        }

        window.requestAnimationFrame(function () {
            if (document.activeElement === popupElement) {
                return;
            }

            const activeElement = document.activeElement;

            if (activeElement !== document.body &&
                activeElement !== markerElement) {
                return;
            }

            applyFocus();
        });
    }

    function focusMarkerElement(marker) {
        if (!marker || typeof marker.getElement !== 'function') {
            return false;
        }

        const markerElement = marker.getElement();

        if (!markerElement ||
            !document.contains(markerElement) ||
            typeof markerElement.focus !== 'function' ||
            markerElement.hasAttribute('disabled') ||
            markerElement.getAttribute('aria-hidden') === 'true') {
            return false;
        }

        try {
            markerElement.focus({ preventScroll: true });
        } catch (error) {
            markerElement.focus();
        }

        return document.activeElement === markerElement;
    }

    function focusMapFallback() {
        if (!elements ||
            !elements.map ||
            !document.contains(elements.map) ||
            typeof elements.map.focus !== 'function') {
            return false;
        }

        try {
            elements.map.focus({ preventScroll: true });
        } catch (error) {
            elements.map.focus();
        }

        return document.activeElement === elements.map;
    }

    function handlePopupOpen(event) {
        const popup = event && event.popup ? event.popup : null;

        if (!popup) {
            return;
        }

        const opener = popup._source || null;

        if (activePopup && activePopup !== popup && activePopup._source) {
            setMarkerPopupAttributes(activePopup._source, false, null);
        }

        popupOpener = opener;
        activePopup = popup;

        applyPopupLayoutOptions(popup);

        const semantics = configurePopupSemantics(popup, opener);

        if (opener) {
            setMarkerPopupAttributes(
                opener,
                true,
                semantics ? semantics.id : null
            );
        }

        if (semantics) {
            focusPopupElement(
                semantics.element,
                opener && typeof opener.getElement === 'function' ?
                    opener.getElement() : null
            );
        }
    }

    function handlePopupClose(event) {
        const popup = event && event.popup ? event.popup : null;
        const closingMarker = popup && popup._source ? popup._source : null;
        const isActivePopup = !activePopup || !popup || popup === activePopup;

        if (closingMarker) {
            setMarkerPopupAttributes(closingMarker, false, null);
        }

        if (!isActivePopup) {
            return;
        }

        const markerToFocus = popupOpener || closingMarker;
        const shouldFocus = focusMarkerAfterPopupClose;

        popupOpener = null;
        activePopup = null;
        focusMarkerAfterPopupClose = false;

        if (shouldFocus) {
            if (!focusMarkerElement(markerToFocus)) {
                focusMapFallback();
            }
            return;
        }

        window.requestAnimationFrame(function () {
            if (document.activeElement !== document.body &&
                document.activeElement !== null &&
                document.contains(document.activeElement)) {
                return;
            }

            if (activePopup) {
                const activeElement = getPopupElement(activePopup);

                if (activeElement && activeElement.contains(document.activeElement)) {
                    return;
                }
            }

            focusMapFallback();
        });
    }

    function handlePopupCloseButtonClick(event) {
        const target = event.target;

        if (!target || typeof target.closest !== 'function') {
            return;
        }

        if (target.closest('.leaflet-popup-close-button')) {
            focusMarkerAfterPopupClose = true;
        }
    }

    function handlePopupCloseButtonKeydown(event) {
        if (event.key !== ' ' &&
            event.key !== 'Spacebar' &&
            event.keyCode !== 32) {
            return;
        }

        const target = event.target;

        if (!target ||
            typeof target.closest !== 'function' ||
            !target.closest('.leaflet-popup-close-button')) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        if (event.repeat ||
            !popupOpener ||
            typeof popupOpener.isPopupOpen !== 'function' ||
            !popupOpener.isPopupOpen()) {
            return;
        }

        focusMarkerAfterPopupClose = true;
        popupOpener.closePopup();
    }

    function handlePopupEscape(event) {
        if (event.key !== 'Escape' && event.keyCode !== 27) {
            return;
        }

        if (!popupOpener ||
            typeof popupOpener.isPopupOpen !== 'function' ||
            !popupOpener.isPopupOpen()) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        focusMarkerAfterPopupClose = true;
        popupOpener.closePopup();
    }

    function addLocationMarkers() {
        addLocationMarker(GOLDEN, 'golden', buildGoldenPopup());
        addLocationMarker(CAMP, 'camp', buildCampPopup());
    }

    function addLocationMarker(location, type, popupContent) {
        const marker = window.L.marker([location.lat, location.lng], {
            icon: createMarkerIcon(type, location.label),
            title: location.markerTitle,
            alt: location.markerAlt,
            keyboard: true,
            riseOnHover: true
        }).addTo(map);

        marker.bindPopup(popupContent, {
            maxWidth: getPopupMaxWidth(),
            minWidth: 160,
            autoPanPadding: [12, 12]
        });

        initializeMarkerPopupSemantics(marker);

        marker.on('add', function () {
            setMarkerAriaLabel(marker, location.markerAlt);
            bindMarkerKeyboard(marker);
            initializeMarkerPopupSemantics(marker);
        });

        setMarkerAriaLabel(marker, location.markerAlt);
        bindMarkerKeyboard(marker);

        return marker;
    }

    function setMarkerAriaLabel(marker, label) {
        const markerElement = marker.getElement();

        if (markerElement) {
            markerElement.setAttribute('aria-label', label);
        }
    }

    function createMarkerIcon(type, label) {
        const symbol = type === 'camp' ? '★' : '●';

        return window.L.divIcon({
            className: 'map-marker map-marker--' + type,
            html: '<span class="map-marker__content" aria-hidden="true">' +
                '<span class="map-marker__label">' + label + '</span>' +
                '<span class="map-marker__pin">' + symbol + '</span>' +
                '<span class="map-marker__stem"></span>' +
                '</span>',
            iconSize: [150, 70],
            iconAnchor: [75, 68],
            popupAnchor: [0, -60]
        });
    }

    function buildCampPopup() {
        return '<p><strong>Camp scout 2026 — L\'Archipel des Étoiles</strong></p>' +
            '<p>M\'Batto Bouaké, Côte d\'Ivoire<br>Destination principale</p>' +
            '<p><a href="' + GOOGLE_MAPS.camp + '" target="_blank" rel="noopener noreferrer">Ouvrir dans Google Maps</a></p>';
    }

    function buildGoldenPopup() {
        return '<p><strong>Terrain Golden — Cité Performer A.</strong></p>' +
            '<p>Point de rassemblement et de départ. Le camp se déroule à M\'Batto Bouaké.</p>' +
            '<p><a href="' + GOOGLE_MAPS.golden + '" target="_blank" rel="noopener noreferrer">Ouvrir dans Google Maps</a></p>';
    }

    function loadRoute() {
        fetch(ROUTE_URL, { credentials: 'same-origin' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('Le fichier GeoJSON est indisponible.');
                }

                return response.json();
            })
            .then(function (geojson) {
                const routeGeojson = validateRoute(geojson);
                const coordinates = routeGeojson.features.reduce(function (allCoordinates, feature) {
                    return allCoordinates.concat(feature.geometry.coordinates);
                }, []);
                const routeBounds = window.L.latLngBounds(
                    coordinates.map(function (coordinate) {
                        return [coordinate[1], coordinate[0]];
                    })
                );

                const casing = window.L.geoJSON(routeGeojson, {
                    interactive: false,
                    className: 'map-route-casing',
                    style: {
                        color: '#ffffff',
                        weight: 9,
                        opacity: 0.9
                    }
                });

                const line = window.L.geoJSON(routeGeojson, {
                    interactive: false,
                    className: 'map-route-line',
                    style: {
                        color: '#8a6a00',
                        weight: 5,
                        opacity: 1
                    }
                });

                routeGroup = window.L.layerGroup([casing, line]).addTo(map);
                routeVisible = true;

                if (elements.toggleRoute) {
                    elements.toggleRoute.hidden = false;
                }

                setRouteToggleState(true);

                if (map.attributionControl) {
                    map.attributionControl.addAttribution(
                        'Tracé : <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> / <a href="https://project-osrm.org/" target="_blank" rel="noopener noreferrer">OSRM</a> (ODbL)'
                    );
                }

                map.fitBounds(routeBounds, {
                    padding: [70, 70],
                    maxZoom: 13,
                    animate: false
                });
            })
            .catch(function () {
                showRouteError();
            });
    }

    function validateRoute(geojson) {
        if (!geojson || geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
            throw new Error('Le GeoJSON ne contient pas une collection de caractéristiques.');
        }

        const validFeatures = geojson.features.filter(function (candidate) {
            if (!candidate || !candidate.geometry || candidate.geometry.type !== 'LineString') {
                return false;
            }

            const coordinates = candidate.geometry.coordinates;

            if (!Array.isArray(coordinates) || coordinates.length < 2) {
                return false;
            }

            const coordinatesAreValid = coordinates.every(function (coordinate) {
                return Array.isArray(coordinate) &&
                    coordinate.length >= 2 &&
                    Number.isFinite(coordinate[0]) &&
                    Number.isFinite(coordinate[1]) &&
                    coordinate[0] >= -180 &&
                    coordinate[0] <= 180 &&
                    coordinate[1] >= -90 &&
                    coordinate[1] <= 90;
            });

            if (!coordinatesAreValid) {
                return false;
            }

            const first = coordinates[0];
            const last = coordinates[coordinates.length - 1];

            return haversineMeters(first, [GOLDEN.lng, GOLDEN.lat]) <= MAX_ROUTE_ENDPOINT_OFFSET_METERS &&
                haversineMeters(last, [CAMP.lng, CAMP.lat]) <= MAX_ROUTE_ENDPOINT_OFFSET_METERS;
        });

        if (validFeatures.length === 0) {
            throw new Error('Le GeoJSON ne contient aucune ligne valide.');
        }

        return {
            type: 'FeatureCollection',
            features: validFeatures
        };
    }

    function haversineMeters(first, second) {
        const earthRadiusMeters = 6371000;
        const longitude1 = first[0] * Math.PI / 180;
        const latitude1 = first[1] * Math.PI / 180;
        const longitude2 = second[0] * Math.PI / 180;
        const latitude2 = second[1] * Math.PI / 180;
        const deltaLatitude = latitude2 - latitude1;
        const deltaLongitude = longitude2 - longitude1;

        const haversine = Math.sin(deltaLatitude / 2) * Math.sin(deltaLatitude / 2) +
            Math.cos(latitude1) * Math.cos(latitude2) *
            Math.sin(deltaLongitude / 2) * Math.sin(deltaLongitude / 2);

        return 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
    }

    function setRouteToggleState(isVisible) {
        if (!elements.toggleRoute) {
            return;
        }

        elements.toggleRoute.textContent = isVisible ? 'Masquer le tracé' : 'Afficher le tracé';
        elements.toggleRoute.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
    }

    function toggleRoute() {
        if (!map || !routeGroup) {
            return;
        }

        if (routeVisible) {
            map.removeLayer(routeGroup);
            routeVisible = false;
            setRouteToggleState(false);

            setMapStatus('Tracé masqué. Les marqueurs et les liens Google Maps restent disponibles.', 'info');
            return;
        }

        routeGroup.addTo(map);
        routeVisible = true;
        setRouteToggleState(true);

        setMapStatus('Tracé affiché.', 'info');
    }

    function requestGeolocation() {
        if (geolocationInProgress) {
            return;
        }

        if (!('geolocation' in navigator)) {
            setMapStatus("La géolocalisation n'est pas disponible dans ce navigateur. Utilisez les liens Google Maps pour préparer votre trajet.", 'error');
            return;
        }

        if (window.isSecureContext === false) {
            setMapStatus("La géolocalisation nécessite une connexion sécurisée (HTTPS). Utilisez les liens Google Maps pour préparer votre trajet.", 'error');
            return;
        }

        if (userMarker && map) {
            map.removeLayer(userMarker);
            userMarker = null;
        }

        if (elements.userRoute) {
            elements.userRoute.hidden = true;
        }

        if (elements.userRouteLink) {
            elements.userRouteLink.href = GOOGLE_MAPS.directionsCamp;
        }

        geolocationInProgress = true;

        if (elements.locate) {
            elements.locate.disabled = true;
            elements.locate.setAttribute('aria-busy', 'true');
        }

        setMapStatus('Recherche de votre position…', 'info');

        try {
            navigator.geolocation.getCurrentPosition(
                handleGeolocationSuccess,
                handleGeolocationError,
                {
                    enableHighAccuracy: false,
                    timeout: GEOLOCATION_TIMEOUT_MS,
                    maximumAge: 0
                }
            );
        } catch (error) {
            finishGeolocation();
            setMapStatus("La géolocalisation n'a pas pu démarrer. Utilisez les liens Google Maps pour préparer votre trajet.", 'error');
        }
    }

    function handleGeolocationSuccess(position) {
        finishGeolocation();

        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const coordinatesAreValid = Number.isFinite(latitude) &&
            Number.isFinite(longitude) &&
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180;

        if (!coordinatesAreValid || !map || !window.L) {
            setMapStatus("Votre position n'a pas pu être affichée sur la carte. Utilisez les liens Google Maps pour préparer votre trajet.", 'error');
            return;
        }

        const latlng = [latitude, longitude];
        const userIcon = createMarkerIcon('user', 'Vous');

        if (userMarker) {
            userMarker.setLatLng(latlng);
            userMarker.setIcon(userIcon);
            setMarkerAriaLabel(userMarker, 'Marqueur de votre position');
            bindMarkerKeyboard(userMarker);
        } else {
            userMarker = window.L.marker(latlng, {
                icon: userIcon,
                title: 'Votre position',
                alt: 'Marqueur de votre position',
                keyboard: true,
                riseOnHover: true
            }).addTo(map);

            setMarkerAriaLabel(userMarker, 'Marqueur de votre position');
            bindMarkerKeyboard(userMarker);
        }

        userMarker.bindPopup(
            '<p><strong>Votre position</strong></p>' +
            '<p>Position utilisée uniquement dans votre navigateur, sans enregistrement.</p>',
            {
                maxWidth: getPopupMaxWidth(),
                minWidth: 160,
                autoPanPadding: [12, 12]
            }
        );

        initializeMarkerPopupSemantics(userMarker);

        map.setView(latlng, 13, { animate: false });
        userMarker.openPopup();

        const origin = latitude.toFixed(6) + ',' + longitude.toFixed(6);

        if (elements.userRouteLink) {
            elements.userRouteLink.href = 'https://www.google.com/maps/dir/?api=1&origin=' +
                encodeURIComponent(origin) +
                '&destination=' + CAMP.lat + ',' + CAMP.lng +
                '&travelmode=driving&dir_action=navigate';
        }

        if (elements.userRoute) {
            elements.userRoute.hidden = false;
        }

        setMapStatus("Position trouvée. Votre position n'est pas enregistrée. Le lien d'itinéraire vers le camp est disponible ci-dessous.", 'success');
    }

    function handleGeolocationError(error) {
        finishGeolocation();

        let message = "La géolocalisation a échoué. Utilisez les liens Google Maps pour préparer votre trajet.";

        if (error && error.code === 1) {
            message = "Localisation refusée. Vous pouvez utiliser les liens Google Maps pour préparer votre trajet.";
        } else if (error && error.code === 2) {
            message = "Position indisponible. Vérifiez que la géolocalisation est activée, puis réessayez ou utilisez Google Maps.";
        } else if (error && error.code === 3) {
            message = "La recherche de votre position a expiré. Réessayez ou utilisez les liens Google Maps.";
        }

        setMapStatus(message, 'error');
    }

    function finishGeolocation() {
        geolocationInProgress = false;

        if (elements.locate) {
            elements.locate.disabled = false;
            elements.locate.removeAttribute('aria-busy');
        }
    }

    function handleTileError() {
        tileErrorCount += 1;

        if (tileErrorReported || tileErrorCount < 3) {
            return;
        }

        tileErrorReported = true;
        setMapStatus("Certaines tuiles OpenStreetMap n'ont pas pu être chargées. Vérifiez votre connexion ; les coordonnées et les liens Google Maps restent disponibles.", 'error');
    }

    function showRouteError() {
        routeGroup = null;
        routeVisible = false;

        if (elements.toggleRoute) {
            elements.toggleRoute.hidden = true;
        }

        setRouteToggleState(false);

        if (elements.routeLegend) {
            elements.routeLegend.hidden = true;
        }

        if (elements.routeDetails) {
            elements.routeDetails.textContent = "Le tracé indicatif n'a pas pu être chargé. Utilisez les liens Google Maps pour préparer votre itinéraire.";
        }

        setMapStatus("Le tracé routier indicatif n'a pas pu être chargé. Les marqueurs et les liens Google Maps restent disponibles.", 'error');
    }

    function showMapError(message) {
        const focusWasInMap = !!(elements &&
            elements.map &&
            elements.map.contains(document.activeElement));

        popupOpener = null;
        activePopup = null;
        focusMarkerAfterPopupClose = false;

        if (map) {
            map.remove();
            map = null;
        }

        routeGroup = null;
        routeVisible = false;
        userMarker = null;

        if (elements.toggleRoute) {
            elements.toggleRoute.hidden = true;
        }

        setRouteToggleState(false);

        if (elements.routeLegend) {
            elements.routeLegend.hidden = true;
        }

        if (elements.routeDetails) {
            elements.routeDetails.textContent = "Le tracé indicatif n'est pas disponible. Utilisez les liens Google Maps pour préparer votre itinéraire.";
        }

        if (elements.locate) {
            elements.locate.hidden = true;
            elements.locate.disabled = false;
            elements.locate.removeAttribute('aria-busy');
        }

        if (elements.locateHelp) {
            elements.locateHelp.hidden = true;
        }

        if (elements.userRoute) {
            elements.userRoute.hidden = true;
        }

        if (elements.hint) {
            elements.hint.textContent = "La carte interactive est indisponible. Utilisez les coordonnées et les liens Google Maps ci-dessus.";
        }

        if (elements.loading) {
            elements.loading.hidden = false;
            elements.loading.replaceChildren();

            const title = document.createElement('p');
            const titleStrong = document.createElement('strong');
            titleStrong.textContent = 'Carte indisponible';
            title.appendChild(titleStrong);

            const detail = document.createElement('p');
            detail.textContent = message;

            elements.loading.appendChild(title);
            elements.loading.appendChild(detail);
        }

        if (elements.map) {
            elements.map.classList.remove('is-ready');
            elements.map.removeAttribute('aria-busy');
        }

        if (focusWasInMap) {
            if (elements.loading) {
                elements.loading.setAttribute('tabindex', '-1');

                try {
                    elements.loading.focus({ preventScroll: true });
                } catch (error) {
                    elements.loading.focus();
                }
            } else {
                focusMapFallback();
            }
        }

        setMapStatus(message, 'error');
    }

    function setMapStatus(message, state) {
        if (!elements.status) {
            return;
        }

        elements.status.textContent = message;

        if (state) {
            elements.status.setAttribute('data-state', state);
        } else {
            elements.status.removeAttribute('data-state');
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
