#!/usr/bin/env python3
"""Construction reproductible et atomique de la sortie de publication.

Source de vérité : tools/publication/manifeste-publication.json
Sortie          : répertoire passé à --output (jamais la racine du dépôt)

Le script ne modifie aucun fichier source. Il vérifie les tailles et les
SHA-256 complets, refuse tout fichier supplémentaire, construit la sortie
dans un répertoire temporaire puis la publie par renommage atomique.

Usages :
  python3 tools/publication/build_publication.py --check
  python3 tools/publication/build_publication.py --output /chemin/sortie
  python3 tools/publication/build_publication.py --verify /chemin/sortie

Codes de sortie : 0 succès, 1 échec (aucune sortie partielle valide).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import stat
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve()
DEFAULT_REPO = SCRIPT.parents[2]
DEFAULT_MANIFEST = SCRIPT.parent / 'manifeste-publication.json'
EXPECTED_COUNTS = {'A': 26, 'B': 14, 'C': 8}
EXPECTED_TOTAL = 48
FULL_SHA256 = re.compile(r'^[0-9a-f]{64}$')
REQUIRED_ROOT_FILES = ('_headers', '404.html')


class PublicationError(RuntimeError):
    pass


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()


def safe_relative_path(value: str) -> str:
    if not isinstance(value, str) or not value:
        raise PublicationError('chemin vide ou non textuel dans le manifeste')
    if '\\' in value:
        raise PublicationError(f'barre oblique inversée interdite: {value!r}')
    path = Path(value)
    if path.is_absolute() or '..' in path.parts or path.parts[0] in ('', '.'):
        raise PublicationError(f'chemin non sûr dans le manifeste: {value!r}')
    if path.as_posix() != value:
        raise PublicationError(f'chemin non normalisé dans le manifeste: {value!r}')
    return value


def load_manifest(path: Path):
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError as exc:
        raise PublicationError(f'manifeste absent: {path}') from exc
    except json.JSONDecodeError as exc:
        raise PublicationError(f'manifeste JSON invalide: {exc}') from exc

    if data.get('hash_algorithm') != 'sha256':
        raise PublicationError('algorithme de hash inattendu dans le manifeste')
    if data.get('expected_counts') != EXPECTED_COUNTS:
        raise PublicationError(
            f'expected_counts incohérent: {data.get("expected_counts")!r}')
    entries = data.get('files')
    if not isinstance(entries, list):
        raise PublicationError('liste files absente ou invalide')

    groups = {'A': [], 'B': [], 'C': []}
    seen = set()
    for index, entry in enumerate(entries):
        if not isinstance(entry, dict):
            raise PublicationError(f'entrée {index} non objet')
        category = entry.get('category')
        if category not in groups:
            raise PublicationError(f'catégorie invalide pour l\'entrée {index}: {category!r}')
        rel = safe_relative_path(entry.get('path'))
        if rel in seen:
            raise PublicationError(f'chemin en doublon dans le manifeste: {rel}')
        seen.add(rel)
        size = entry.get('size')
        if not isinstance(size, int) or isinstance(size, bool) or size < 0:
            raise PublicationError(f'taille invalide pour {rel}')
        digest = entry.get('sha256')
        if not isinstance(digest, str) or not FULL_SHA256.fullmatch(digest):
            raise PublicationError(f'SHA-256 complet invalide pour {rel}')
        groups[category].append({
            'category': category,
            'path': rel,
            'size': size,
            'sha256': digest,
        })

    if len(entries) != EXPECTED_TOTAL:
        raise PublicationError(
            f'nombre total d\'entrées incohérent: {len(entries)} != {EXPECTED_TOTAL}')
    for category in ('A', 'B', 'C'):
        count = len(groups[category])
        if count != EXPECTED_COUNTS[category]:
            raise PublicationError(
                f'catégorie {category} incohérente: {count} != {EXPECTED_COUNTS[category]}')
    if not groups['A']:
        raise PublicationError('catégorie A vide')
    return groups['A'], groups['B'], groups['C']


def verify_source(repo: Path, entry: dict) -> str:
    rel = entry['path']
    source = repo / rel
    try:
        info = os.lstat(source)
    except FileNotFoundError as exc:
        raise PublicationError(f'source attendue absente: {rel}') from exc
    if stat.S_ISLNK(info.st_mode):
        raise PublicationError(f'lien symbolique interdit: {rel}')
    if not stat.S_ISREG(info.st_mode):
        raise PublicationError(f'source non régulière: {rel}')
    resolved = source.resolve()
    if resolved != repo and repo not in resolved.parents:
        raise PublicationError(f'source hors du dépôt: {rel} -> {resolved}')
    size = info.st_size
    if size != entry['size']:
        raise PublicationError(
            f'taille inattendue: {rel} {size} != {entry["size"]}')
    digest = sha256(source)
    if digest != entry['sha256']:
        raise PublicationError(
            f'SHA-256 inattendu: {rel} {digest} != {entry["sha256"]}')
    return digest


def expected_directories(paths) -> set:
    directories = set()
    for rel in paths:
        parent = Path(rel).parent
        while parent.as_posix() not in ('.', ''):
            directories.add(parent.as_posix())
            parent = parent.parent
    return directories


def collect_tree(root: Path):
    files = {}
    directories = set()
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        current = Path(dirpath)
        for name in dirnames:
            child = current / name
            if child.is_symlink():
                raise PublicationError(
                    f'lien symbolique interdit dans la sortie: {child.relative_to(root)}')
            directories.add(child.relative_to(root).as_posix())
        for name in filenames:
            child = current / name
            if child.is_symlink():
                raise PublicationError(
                    f'lien symbolique interdit dans la sortie: {child.relative_to(root)}')
            if not child.is_file():
                raise PublicationError(
                    f'entrée non régulière dans la sortie: {child.relative_to(root)}')
            files[child.relative_to(root).as_posix()] = child
    return files, directories


def verify_tree(root: Path, entries) -> int:
    if not root.exists():
        raise PublicationError(f'sortie absente: {root}')
    if root.is_symlink() or not root.is_dir():
        raise PublicationError(f'sortie non répertoire ou lien symbolique: {root}')
    expected = {entry['path']: entry for entry in entries}
    actual, actual_dirs = collect_tree(root)

    missing = sorted(set(expected) - set(actual))
    extra = sorted(set(actual) - set(expected))
    if missing:
        raise PublicationError(f'fichiers manquants dans la sortie: {missing}')
    if extra:
        raise PublicationError(f'fichiers non autorisés dans la sortie: {extra}')
    extra_dirs = sorted(actual_dirs - expected_directories(expected))
    if extra_dirs:
        raise PublicationError(f'répertoires non autorisés dans la sortie: {extra_dirs}')

    total = 0
    for rel, entry in expected.items():
        target = actual[rel]
        size = target.stat().st_size
        if size != entry['size']:
            raise PublicationError(
                f'taille de sortie inattendue: {rel} {size} != {entry["size"]}')
        digest = sha256(target)
        if digest != entry['sha256']:
            raise PublicationError(
                f'SHA-256 de sortie inattendu: {rel} {digest} != {entry["sha256"]}')
        total += size

    for required in REQUIRED_ROOT_FILES:
        if required not in expected:
            raise PublicationError(f'fichier de configuration absent du manifeste: {required}')
        if not (root / required).is_file():
            raise PublicationError(f'fichier de configuration absent de la racine: {required}')
    return total


def check_sources(repo: Path, entries) -> int:
    total = 0
    for entry in entries:
        verify_source(repo, entry)
        total += entry['size']
    return total


def publish(repo: Path, manifest: Path, output: Path) -> None:
    a_entries, _, _ = load_manifest(manifest)
    print(f'Manifeste : {manifest}')
    print(f'Dépôt     : {repo}')
    print(f'Sortie    : {output}')
    print(f'Liste blanche : {len(a_entries)} fichiers A, SHA-256 complets')

    total = check_sources(repo, a_entries)
    print(f'Sources vérifiées : {len(a_entries)}/{len(a_entries)}, {total} octets')

    if output == repo or output in repo.parents or repo in output.parents:
        raise PublicationError('la sortie doit être hors du dépôt source')
    if output == Path(output.anchor):
        raise PublicationError('la sortie ne peut pas être la racine du système')

    parent = output.parent
    parent.mkdir(parents=True, exist_ok=True)
    token = f'{os.getpid()}-{secrets.token_hex(4)}'
    temporary = parent / f'.{output.name}.tmp-{token}'
    backup = parent / f'.{output.name}.old-{token}'
    old_moved = False
    try:
        temporary.mkdir()
        for entry in a_entries:
            source = repo / entry['path']
            target = temporary / entry['path']
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        verify_tree(temporary, a_entries)
        print(f'Sortie temporaire vérifiée : {len(a_entries)}/{len(a_entries)} fichiers, '
              f'aucun extra, aucun lien symbolique')

        check_sources(repo, a_entries)
        print('Sources inchangées après copie : oui')

        if output.is_symlink():
            raise PublicationError(f'sortie existante est un lien symbolique: {output}')
        if output.exists() and not output.is_dir():
            raise PublicationError(f'sortie existante non répertoire: {output}')
        if output.exists():
            os.rename(output, backup)
            old_moved = True
        try:
            os.rename(temporary, output)
        except OSError:
            if old_moved and backup.exists() and not output.exists():
                os.rename(backup, output)
                old_moved = False
            raise
        if old_moved:
            shutil.rmtree(backup)
            old_moved = False
    except Exception:
        if temporary.exists():
            shutil.rmtree(temporary, ignore_errors=True)
        if old_moved and backup.exists() and not output.exists():
            os.rename(backup, output)
        raise

    print(f'RÉSULTAT: PUBLICATION OK — {len(a_entries)} fichiers, {total} octets')


def verify_existing(manifest: Path, output: Path) -> None:
    a_entries, _, _ = load_manifest(manifest)
    total = verify_tree(output, a_entries)
    print(f'Manifeste : {manifest}')
    print(f'Sortie    : {output}')
    print(f'RÉSULTAT: SORTIE CONFORME — {len(a_entries)} fichiers, {total} octets')


def main() -> int:
    parser = argparse.ArgumentParser(
        description='Construit ou vérifie la sortie de publication par liste blanche.')
    parser.add_argument('--repo', type=Path, default=DEFAULT_REPO,
                        help='racine du dépôt source (défaut: %(default)s)')
    parser.add_argument('--manifest', type=Path, default=DEFAULT_MANIFEST,
                        help='manifeste JSON (défaut: %(default)s)')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', action='store_true',
                      help='vérifie uniquement les sources A')
    mode.add_argument('--output', type=Path,
                      help='construit la sortie de publication')
    mode.add_argument('--verify', type=Path,
                      help='vérifie une sortie existante sans la modifier')
    args = parser.parse_args()

    repo = args.repo.resolve()
    manifest = args.manifest.resolve()
    if not repo.is_dir():
        raise PublicationError(f'dépôt introuvable: {repo}')

    if args.check:
        a_entries, _, _ = load_manifest(manifest)
        total = check_sources(repo, a_entries)
        print(f'RÉSULTAT: SOURCES CONFORMES — {len(a_entries)} fichiers, {total} octets')
    elif args.output is not None:
        publish(repo, manifest, args.output.expanduser().absolute())
    else:
        verify_existing(manifest, args.verify.expanduser().absolute())
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except PublicationError as exc:
        print(f'RÉSULTAT: ÉCHEC — {exc}', file=sys.stderr)
        sys.exit(1)
