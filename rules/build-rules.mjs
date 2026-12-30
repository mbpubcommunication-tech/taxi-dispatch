// Génère database.rules.json — règles multi-clients (chaque admin a son espace isolé).
// Les règles Realtime Database n'ont pas de fonctions : on assemble les conditions ici.
import { writeFileSync } from 'node:fs';

const SUPER = "(auth != null && root.child('config/superUid').val() === auth.uid)";
const ORG_ON = (o) => `root.child('orgs/' + ${o} + '/active').val() === true`;
const ADMIN = (o) => `(auth != null && root.child('orgs/' + ${o} + '/ownerUid').val() === auth.uid && ${ORG_ON(o)})`;
const APPROVED = (o) => `(auth != null && root.child('orgData/' + ${o} + '/members/' + auth.uid + '/approved').val() === true && root.child('userOrg/' + auth.uid).val() === ${o} && ${ORG_ON(o)})`;
const ASSIGNED = (o, r) => `(auth != null && root.child('orgData/' + ${o} + '/rides/' + ${r} + '/assignedTo').val() === auth.uid && ${ORG_ON(o)})`;
const NOW_OK = 'newData.isNumber() && newData.val() <= now + 60000';
const str = (max) => `newData.isString() && newData.val().length <= ${max}`;
const num = 'newData.isNumber()';
const lat = 'newData.isNumber() && newData.val() >= -90 && newData.val() <= 90';
const lng = 'newData.isNumber() && newData.val() >= -180 && newData.val() <= 180';
const STEP = "($step === 'enroute' || $step === 'arrived' || $step === 'onboard' || $step === 'dropped')";
const transitions = [['assigned', 'enroute'], ['enroute', 'arrived'], ['arrived', 'onboard'], ['onboard', 'dropped']]
  .map(([a, b]) => `(data.val() === '${a}' && newData.val() === '${b}')`).join(' || ');
const place = {
  '.validate': "newData.hasChildren(['label', 'short', 'lat', 'lng'])",
  label: { '.validate': str(400) }, short: { '.validate': str(200) },
  lat: { '.validate': lat }, lng: { '.validate': lng }, $other: { '.validate': false }
};
const rideStatus = "newData.isString() && (newData.val() === 'open' || newData.val() === 'assigned' || newData.val() === 'enroute' || newData.val() === 'arrived' || newData.val() === 'onboard' || newData.val() === 'dropped' || newData.val() === 'cancelled')";

const rules = {
  rules: {
    '.read': false,
    '.write': false,

    config: {
      superUid: {
        '.read': true,
        // Le premier compte qui se déclare super-admin (le vendeur) le devient, définitivement
        '.write': 'auth != null && !data.exists() && newData.val() === auth.uid'
      }
    },

    // Codes de licence vendus : un code = un espace client
    licenses: {
      '.read': SUPER,
      $code: {
        '.read': 'auth != null',
        '.write': `${SUPER}`,
        '.validate': "newData.hasChildren(['createdAt'])",
        createdAt: { '.validate': NOW_OK },
        note: { '.validate': str(120) },
        // Un client « consomme » le code en créant son espace, une seule fois
        usedBy: {
          '.write': "auth != null && !data.exists() && data.parent().exists() && newData.val() === auth.uid && newData.parent().parent().parent().child('orgs/' + newData.parent().child('orgId').val() + '/ownerUid').val() === auth.uid",
          '.validate': 'newData.isString()'
        },
        orgId: {
          '.write': "auth != null && !data.exists() && data.parent().exists() && newData.parent().child('usedBy').val() === auth.uid && newData.parent().parent().parent().child('orgs/' + newData.val() + '/ownerUid').val() === auth.uid",
          '.validate': 'newData.isString()'
        },
        $other: { '.validate': false }
      }
    },

    orgs: {
      '.read': SUPER,
      $org: {
        '.read': `${SUPER} || (auth != null && data.child('ownerUid').val() === auth.uid)`,
        // Création de l'espace par l'admin, avec un code de licence libre
        '.write': `${SUPER} || (auth != null && !data.exists() && newData.child('ownerUid').val() === auth.uid && root.child('licenses/' + newData.child('license').val() + '/createdAt').exists() && !root.child('licenses/' + newData.child('license').val() + '/usedBy').exists() && newData.parent().parent().child('licenses/' + newData.child('license').val() + '/usedBy').val() === auth.uid)`,
        '.validate': "newData.hasChildren(['name', 'ownerUid', 'license', 'active', 'createdAt'])",
        name: {
          '.read': true,
          '.write': `auth != null && data.parent().child('ownerUid').val() === auth.uid`,
          '.validate': 'newData.isString() && newData.val().length >= 2 && newData.val().length <= 60'
        },
        ownerUid: { '.validate': 'newData.isString() && (!data.exists() || data.val() === newData.val())' },
        license: { '.validate': 'newData.isString() && (!data.exists() || data.val() === newData.val())' },
        // Seul le super-admin peut suspendre ou réactiver un client (ex. abonnement impayé)
        active: { '.read': true, '.validate': `newData.isBoolean() && (${SUPER} || newData.val() === true)` },
        createdAt: { '.validate': NOW_OK },
        ownerName: { '.validate': str(60) },
        ownerPhone: { '.validate': str(25) },
        $other: { '.validate': false }
      }
    },

    // À quel espace appartient chaque compte
    userOrg: {
      $uid: {
        '.read': `auth != null && auth.uid === $uid`,
        '.write': `(auth != null && auth.uid === $uid && !data.exists() && newData.isString() && (root.child('orgs/' + newData.val() + '/name').exists() || newData.parent().parent().child('orgs/' + newData.val() + '/ownerUid').val() === auth.uid)) || (data.exists() && !newData.exists() && ${ADMIN('data.val()')}) || ${SUPER}`
      }
    },

    orgData: {
      $org: {
        settings: {
          '.read': `${ADMIN('$org')} || ${APPROVED('$org')}`,
          '.write': ADMIN('$org'),
          whatsappGroup: { '.validate': str(300) },
          telegramGroup: { '.validate': str(300) },
          autoDelaySec: { '.validate': 'newData.isNumber() && newData.val() >= 10 && newData.val() <= 600' },
          defaultMode: { '.validate': "newData.val() === 'manual' || newData.val() === 'auto'" },
          $other: { '.validate': false }
        },
        members: {
          '.read': ADMIN('$org'),
          $uid: {
            '.read': 'auth != null && auth.uid === $uid',
            '.write': `${ADMIN('$org')} || (auth != null && auth.uid === $uid && (root.child('userOrg/' + auth.uid).val() === $org || newData.parent().parent().parent().parent().child('userOrg/' + auth.uid).val() === $org) && newData.exists() && ((!data.exists() && newData.child('approved').val() === false) || (data.exists() && newData.child('approved').val() === data.child('approved').val())))`,
            '.validate': "newData.hasChildren(['name', 'phone', 'approved'])",
            name: { '.validate': 'newData.isString() && newData.val().length >= 2 && newData.val().length <= 60' },
            phone: { '.validate': 'newData.isString() && newData.val().length >= 6 && newData.val().length <= 25' },
            email: { '.validate': str(120) },
            car: { '.validate': str(60) },
            plate: { '.validate': str(20) },
            approved: { '.validate': 'newData.isBoolean()' },
            createdAt: { '.validate': NOW_OK },
            $other: { '.validate': false }
          }
        },
        presence: {
          '.read': ADMIN('$org'),
          $uid: {
            '.read': 'auth != null && auth.uid === $uid',
            '.write': `${ADMIN('$org')} || (auth != null && auth.uid === $uid && ${APPROVED('$org')})`,
            '.validate': "newData.hasChildren(['online', 'updatedAt'])",
            online: { '.validate': 'newData.isBoolean()' },
            lat: { '.validate': lat }, lng: { '.validate': lng },
            accuracy: { '.validate': num }, heading: { '.validate': num }, speed: { '.validate': num },
            updatedAt: { '.validate': NOW_OK },
            $other: { '.validate': false }
          }
        },
        rides: {
          '.read': `${ADMIN('$org')} || ${APPROVED('$org')}`,
          '.indexOn': ['createdAt'],
          $rid: {
            '.write': ADMIN('$org'),
            '.validate': "newData.hasChildren(['pickup', 'dropoff', 'price', 'status', 'createdAt'])",
            pickup: place, dropoff: place,
            price: { '.validate': 'newData.isNumber() && newData.val() > 0 && newData.val() < 100000' },
            passengers: { '.validate': num }, notes: { '.validate': str(1000) },
            scheduledAt: { '.validate': num },
            mode: { '.validate': "newData.val() === 'manual' || newData.val() === 'auto'" },
            tripKm: { '.validate': num }, tripMin: { '.validate': num },
            createdAt: { '.validate': NOW_OK }, assignedAt: { '.validate': NOW_OK }, cancelledAt: { '.validate': NOW_OK },
            assignedName: { '.validate': str(60) },
            // Attribuée une seule fois, à un chauffeur validé de CET espace
            assignedTo: {
              '.validate': "newData.isString() && (!data.exists() || data.val() === newData.val()) && root.child('orgData/' + $org + '/members/' + newData.val() + '/approved').val() === true && (data.exists() || newData.parent().child('status').val() === 'assigned')"
            },
            status: {
              '.write': `${ASSIGNED('$org', '$rid')} && (${transitions})`,
              '.validate': rideStatus
            },
            timeline: {
              $step: {
                '.write': `${ASSIGNED('$org', '$rid')} && !data.exists() && ${STEP}`,
                '.validate': `${NOW_OK} && ${STEP}`
              }
            },
            stepPos: {
              $step: {
                '.write': `${ASSIGNED('$org', '$rid')} && !data.exists() && ${STEP}`,
                '.validate': "newData.hasChildren(['lat', 'lng'])",
                lat: { '.validate': lat }, lng: { '.validate': lng },
                acc: { '.validate': num }, dist: { '.validate': num },
                $other: { '.validate': false }
              }
            },
            $other: { '.validate': false }
          }
        },
        rideClients: {
          $rid: {
            '.read': `${ADMIN('$org')} || ${ASSIGNED('$org', '$rid')}`,
            '.write': ADMIN('$org'),
            name: { '.validate': str(80) }, phone: { '.validate': str(30) },
            $other: { '.validate': false }
          }
        },
        rideTrack: {
          $rid: {
            '.read': ADMIN('$org'),
            '.write': ADMIN('$org'),
            $pt: {
              '.write': `${ASSIGNED('$org', '$rid')} && !data.exists() && (root.child('orgData/' + $org + '/rides/' + $rid + '/status').val() === 'enroute' || root.child('orgData/' + $org + '/rides/' + $rid + '/status').val() === 'arrived' || root.child('orgData/' + $org + '/rides/' + $rid + '/status').val() === 'onboard')`,
              '.validate': "newData.hasChildren(['lat', 'lng', 't'])",
              lat: { '.validate': lat }, lng: { '.validate': lng }, t: { '.validate': NOW_OK },
              $other: { '.validate': false }
            }
          }
        },
        candidates: {
          '.read': ADMIN('$org'),
          $rid: {
            $uid: {
              '.read': 'auth != null && auth.uid === $uid',
              '.write': `${ADMIN('$org')} || (auth != null && auth.uid === $uid && ${APPROVED('$org')} && root.child('orgData/' + $org + '/rides/' + $rid + '/status').val() === 'open')`,
              '.validate': "newData.hasChildren(['at', 'lat', 'lng'])",
              at: { '.validate': NOW_OK }, lat: { '.validate': lat }, lng: { '.validate': lng },
              etaMin: { '.validate': num }, km: { '.validate': num },
              $other: { '.validate': false }
            }
          }
        }
      }
    }
  }
};

writeFileSync(new URL('../database.rules.json', import.meta.url), JSON.stringify(rules, null, 2));
console.log('database.rules.json généré');
