# Growth OS German UI fixes on top of the upstream de-DE catalogues. Idempotent; re-run after
# every `lingui extract` or translation pull, then `lingui compile --typescript`.
#   python3 scripts/growth-os-de-fixes.py
import os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packages') + '/'
FRONT = ROOT + 'twenty-front/src/locales/de-DE.po'
SERVER = ROOT + 'twenty-server/src/engine/core-modules/i18n/locales/de-DE.po'

def esc(s): return s.replace('\\', '\\\\').replace('"', '\\"')

def setmsg(path, msgid, msgstr, ctx=None, required=True):
    s = open(path, encoding='utf-8').read()
    ctxpart = (r'msgctxt "%s"\n' % re.escape(esc(ctx))) if ctx else r'(?:msgctxt "[^"\n]*"\n)?' if ctx is None else ''
    pat = re.compile(r'(^|\n)(' + ('msgctxt "%s"\n' % re.escape(esc(ctx)) if ctx else '') + r'msgid "' + re.escape(esc(msgid)) + r'"\n)msgstr "(?:[^"\\\n]|\\.)*"')
    n = 0
    def rep(m):
        nonlocal n
        # without ctx, skip entries that have a msgctxt line directly before
        if not ctx:
            before = s[:m.start(2)]
            if before.rstrip('\n').split('\n')[-1].startswith('msgctxt'):
                return m.group(0)
        n += 1
        return m.group(1) + m.group(2) + 'msgstr "%s"' % esc(msgstr)
    s2 = pat.sub(rep, s)
    if n == 0 and required:
        sys.exit('NOT FOUND: %s | %s | %s' % (path, ctx, msgid))
    open(path, 'w', encoding='utf-8').write(s2)
    return n

def subst_msgstr(path, old, new):
    lines = open(path, encoding='utf-8').read().split('\n')
    n = 0
    for i, l in enumerate(lines):
        if l.startswith('msgstr "') and re.search(old, l):
            lines[i] = re.sub(old, new, l); n += 1
    open(path, 'w', encoding='utf-8').write('\n'.join(lines))
    return n

# --- Front ---
F = [
    ('Experience', 'Darstellung'),
    ('Experience - Settings', 'Darstellung - Einstellungen'),
    ('APIs & Webhooks', 'APIs & Webhooks'),
    ('APIs & Webhooks - Settings', 'APIs & Webhooks - Einstellungen'),
    ('Go to APIs & Webhooks settings', 'Zu den Einstellungen für APIs & Webhooks gehen'),
    ('{0} trial', '{0}-Testphase'),
    ('{label} trial · {0} days left', '{label}-Testphase · noch {0} Tage'),
    ('{label} trial · 1 day left', '{label}-Testphase · noch 1 Tag'),
    ('Next invoice on {nextInvoiceDate}', 'Nächste Rechnung am {nextInvoiceDate}'),
    ('{0}-day Growth trial, no card required. After the trial, unpaid workspaces keep Starter limits for 7 days and then become read-only; data is never deleted automatically and can always be exported. Billed by ScalePoint Ventures Oy.',
     '{0} Tage Growth-Testphase, ohne Karte. Nach der Testphase behalten unbezahlte Arbeitsbereiche 7 Tage lang die Starter-Limits und werden dann schreibgeschützt; Daten werden nie automatisch gelöscht und lassen sich jederzeit exportieren. Abrechnung durch ScalePoint Ventures Oy.'),
    # rc6 plurals: plan meters and sidebar seat line (count-aware labels)
    ('{pipelineCount, plural, one {Pipeline} other {Pipelines}}', '{pipelineCount, plural, one {Pipeline} other {Pipelines}}'),
    ('{userCount, plural, one {User} other {Users}}', '{userCount, plural, one {Benutzer} other {Benutzer}}'),
    ('{seatsAllowed, plural, one {{seatsUsed} of # seat in use} other {{seatsUsed} of # seats in use}}', '{seatsAllowed, plural, one {{seatsUsed} von # Platz belegt} other {{seatsUsed} von # Plätzen belegt}}'),
    ('{seatsUsed, plural, one {# seat in use} other {# seats in use}}', '{seatsUsed, plural, one {# Platz belegt} other {# Plätze belegt}}'),
]
for mid, mstr in F:
    setmsg(FRONT, mid, mstr, required=not mid.startswith('APIs & Webhooks') and not mid.startswith('Go to APIs'))

# One word for "user" in German: Benutzer (upstream uses it ~100x).
print('front Nutzer->Benutzer', subst_msgstr(FRONT, r'(?<![Bb]e)(?<![A-Za-zäöü])Nutzer', 'Benutzer'))
print('front Nutzers->Benutzers', subst_msgstr(FRONT, r'des Nutzers', 'des Benutzers'))
setmsg(FRONT, "You're about to change your workspace subdomain. This action will log out all users.",
       'Du bist dabei, die Subdomain deines Arbeitsbereichs zu ändern. Dadurch werden alle Benutzer abgemeldet.', required=False)

# --- Server (standard objects, command menu) ---
S = [
    ('commandMenuItem.label', 'Go to Experience Settings', 'Zu den Darstellungs-Einstellungen gehen'),
    ('commandMenuItem.shortLabel', 'Experience', 'Darstellung'),
    ('commandMenuItem.label', 'Go to MCP & APIs Settings', 'Zu den Einstellungen für MCP & APIs gehen'),
    ('commandMenuItem.label', 'Go to Admin Panel Settings', 'Zum Admin-Bereich gehen'),
    ('commandMenuItem.shortLabel', 'Admin Panel', 'Admin-Bereich'),
    ('commandMenuItem.label', 'Go to Billing Settings', 'Zu Tarif & Abrechnung gehen'),
    # Gender-neutral: "Neue/Neues {x}" cannot fit Unternehmen (n), Person (f) and Verkaufschance (f) at once.
    ('commandMenuItem.shortLabel', 'New {objectLabelSingular}', '{objectLabelSingular} anlegen'),
    ('commandMenuItem.label', 'Create new {objectLabelSingular}', '{objectLabelSingular} neu anlegen'),
    ('commandMenuItem.label', 'Navigate to next {objectLabelSingular}', 'Nächster Eintrag ({objectLabelSingular})'),
    ('commandMenuItem.label', 'Navigate to previous {objectLabelSingular}', 'Vorheriger Eintrag ({objectLabelSingular})'),
]
for ctx, mid, mstr in S:
    setmsg(SERVER, mid, mstr, ctx=ctx, required=mid not in ('Go to Billing Settings', 'Experience', 'Admin Panel'))

# Opportunity -> Verkaufschance (f) in every German msgstr of the server catalogue.
OPP = [
    (r'Opportunities nach Inhaber', 'Verkaufschancen nach Inhaber'),
    (r'Eigene Opportunities', 'Eigene Verkaufschancen'),
    (r'Opportunity-Betrag', 'Betrag der Verkaufschance'),
    (r'Opportunity-Unternehmen', 'Unternehmen der Verkaufschance'),
    (r'Opportunity-Inhaber', 'Inhaber der Verkaufschance'),
    (r'Opportunity-Datensatzposition', 'Datensatzposition der Verkaufschance'),
    (r'Opportunity-Phase', 'Phase der Verkaufschance'),
    (r'Opportunity-', 'Verkaufschancen-'),
    (r'\bOpportunities\b', 'Verkaufschancen'),
    (r'\bOpportunity\b', 'Verkaufschance'),
    (r'\bopportunities\b', 'Verkaufschancen'),
    (r'\bopportunity\b', 'Verkaufschance'),
]
for old, new in OPP:
    print('server', old, subst_msgstr(SERVER, old, new))
setmsg(SERVER, "That email and password don’t match.", "E-Mail-Adresse und Passwort passen nicht zusammen.", required=False)
