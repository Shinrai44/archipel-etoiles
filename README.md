# 🏕️ L'Archipel des Étoiles - Site Web Camp Scout 2025

Bienvenue dans le dépôt du site officiel du Camp de Noël **"L'Archipel des Étoiles"** (Scouts Cité Performer - Oghlwapo).

Ce projet est une landing page moderne, conçue pour informer les parents et motiver les jeunes, avec une attention particulière portée à l'expérience utilisateur (UX) et au design (UI).

## 🌟 Fonctionnalités Clés

### 🎨 Design & UI
* **Palette "Aventure" :** Une identité visuelle unique qui évite les clichés de Noël (Vert/Rouge) pour privilégier des tons Bleu Pétrole, Orange Sable et Or.
* **Glowmorphism :** Utilisation de l'effet "verre givré" (Glassmorphism) combiné à des lueurs néons (Glow) pour les sections.
* **Responsive Design :** 100% adapté aux mobiles (Smartphone, Tablette, Desktop).

### ⚡ Expérience Utilisateur (UX)
* **Smart Dark Mode :**
    * Basculer automatique en mode nuit entre **18h00 et 07h00**.
    * Bouton manuel (Lune/Soleil) pour forcer le thème.
    * Adaptation totale (Header, Footer, Cartes).
* **Loading Screen Dynamique :** Animation d'introduction "Système Solaire" avec blocage du scroll pendant le chargement.
* **Navigation Fluide :** Menu "Sticky" avec correction du décalage de scroll (`scroll-padding-top`).
* **Programme Interactif :** Système d'onglets (Tabs) pour consulter le planning jour par jour sans surcharger la page.

## 🛠️ Stack Technique

Ce projet est construit sans framework lourd pour garantir rapidité et simplicité :
* **HTML5 :** Sémantique (`<header>`, `<main>`, `<section>`).
* **CSS3 :**
    * Utilisation des **Variables CSS** (`:root`) pour une gestion facile des couleurs.
    * **Flexbox & Grid** pour la mise en page.
    * Animations `@keyframes` pour le loader.
* **JavaScript (Vanilla) :** Gestion du menu burger, du mode nuit et des onglets.

## 📂 Structure du Projet

```text
/camp-oghlwapo
│
├── index.html      # Structure principale de la page
├── style.css       # Tous les styles (Glowmorphism, Responsive, Dark Mode)
├── script.js       # Logique (Loader, Menu, Thème, Tabs)
└── README.md       # Documentation du projet