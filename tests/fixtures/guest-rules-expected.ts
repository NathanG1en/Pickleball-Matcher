/**
 * Guest rule outcomes recorded from Postgres before the rules left SQL (#224). Production is
 * the reference: the in-memory fake and any rewrite must produce exactly these views. One
 * deliberate change: the merged record now carries its guest profile id (it was left out).
 */
export const GUEST_RULES_EXPECTED: Record<string, unknown> = {
  "linkIntoExisting.result": {
    "id": "riley_g1",
    "name": "Riley",
    "accountId": "acc_riley",
    "guestAccountId": null,
    "username": "riley"
  },
  "linkIntoExisting.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 996.308,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1007.404,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1007.404,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "hal",
        "groupId": "g1",
        "name": "Hal",
        "gender": "male",
        "accountId": null,
        "guestAccountId": "guest_hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1188.883,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 1,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "gone": true
      },
      {
        "id": "guest_hal",
        "name": "Hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 996.308,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1188.883,
        "ratedGamesPlayed": 2
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  },
  "linkConvert.result": {
    "id": "hal",
    "name": "Sam",
    "accountId": "acc_sam",
    "guestAccountId": null,
    "username": "sam"
  },
  "linkConvert.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "gus",
        "groupId": "g1",
        "name": "Gus",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "hal",
        "groupId": "g1",
        "name": "Sam",
        "gender": "male",
        "accountId": "acc_sam",
        "guestAccountId": null,
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1180.768,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "gus",
        "joinedRound": 1,
        "leftRound": 2
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 2,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "gus"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "gus"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "name": "Gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1
      },
      {
        "id": "guest_hal",
        "gone": true
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1180.768,
        "ratedGamesPlayed": 1
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  },
  "claim.result": {
    "username": "riley",
    "mergedGroupIds": [
      "g1",
      "g2"
    ]
  },
  "claim.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 996.308,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1007.404,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1007.404,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "hal",
        "groupId": "g1",
        "name": "Hal",
        "gender": "male",
        "accountId": null,
        "guestAccountId": "guest_hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "new:g2:acc_riley",
        "groupId": "g2",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1188.883,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1188.883,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 1,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "gone": true
      },
      {
        "id": "guest_hal",
        "name": "Hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 996.308,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1188.883,
        "ratedGamesPlayed": 2
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  },
  "guestLinkSource.result": {
    "id": "gus",
    "name": "Gus",
    "accountId": null,
    "guestAccountId": "guest_gus",
    "username": null
  },
  "guestLinkSource.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 996.62,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1005.424,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1005.424,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "gus",
        "groupId": "g1",
        "name": "Gus",
        "gender": "male",
        "accountId": null,
        "guestAccountId": "guest_gus",
        "initialRating": 1100,
        "rating": 1110.504,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1181.123,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "gus",
        "joinedRound": 1,
        "leftRound": 2
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 2,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "gus"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "gus"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "name": "Gus",
        "initialRating": 1100,
        "rating": 1110.504,
        "ratedGamesPlayed": 1
      },
      {
        "id": "guest_hal",
        "gone": true
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 996.62,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1181.123,
        "ratedGamesPlayed": 1
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  },
  "guestLinkTarget.result": {
    "id": "kim",
    "name": "Gus",
    "accountId": null,
    "guestAccountId": "guest_gus",
    "username": null
  },
  "guestLinkTarget.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "gus",
        "groupId": "g1",
        "name": "Gus",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "hal",
        "groupId": "g1",
        "name": "Hal",
        "gender": "male",
        "accountId": null,
        "guestAccountId": "guest_hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "kim",
        "groupId": "g2",
        "name": "Gus",
        "gender": "female",
        "accountId": null,
        "guestAccountId": "guest_gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1180.768,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "gus",
        "joinedRound": 1,
        "leftRound": 2
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 2,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "gus"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "gus"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "name": "Gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1
      },
      {
        "id": "guest_hal",
        "name": "Hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1180.768,
        "ratedGamesPlayed": 1
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  },
  "merge.result": {
    "id": "gus",
    "name": "Gus H",
    "accountId": null,
    "guestAccountId": "guest_gus",
    "username": null
  },
  "merge.view": {
    "players": [
      {
        "id": "f1",
        "groupId": "g1",
        "name": "F1",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f2",
        "groupId": "g1",
        "name": "F2",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f2",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f3",
        "groupId": "g1",
        "name": "F3",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f3",
        "initialRating": 1000,
        "rating": 1000.055,
        "ratedGamesPlayed": 2,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "f4",
        "groupId": "g1",
        "name": "F4",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_f4",
        "initialRating": 1000,
        "rating": 1000,
        "ratedGamesPlayed": 0,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "gus",
        "groupId": "g1",
        "name": "Gus",
        "gender": null,
        "accountId": null,
        "guestAccountId": "guest_gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      },
      {
        "id": "riley_g1",
        "groupId": "g1",
        "name": "Riley",
        "gender": "female",
        "accountId": "acc_riley",
        "guestAccountId": null,
        "initialRating": 1200,
        "rating": 1180.768,
        "ratedGamesPlayed": 1,
        "active": true,
        "initialRatingEdited": false
      }
    ],
    "attendance": [
      {
        "playerId": "f1",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f2",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f3",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "f4",
        "joinedRound": 1,
        "leftRound": null
      },
      {
        "playerId": "gus",
        "joinedRound": 1,
        "leftRound": 2
      },
      {
        "playerId": "riley_g1",
        "joinedRound": 2,
        "leftRound": null
      }
    ],
    "rounds": [
      {
        "round": "r1",
        "team1": [
          "f1",
          "gus"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "riley_g1"
        ]
      },
      {
        "round": "r2",
        "team1": [
          "f1",
          "riley_g1"
        ],
        "team2": [
          "f2",
          "f3"
        ],
        "sits": [
          "f4",
          "gus"
        ]
      }
    ],
    "guests": [
      {
        "id": "guest_gus",
        "name": "Gus",
        "initialRating": 900,
        "rating": 920.497,
        "ratedGamesPlayed": 1
      },
      {
        "id": "guest_hal",
        "name": "Hal",
        "initialRating": 1100,
        "rating": 1100,
        "ratedGamesPlayed": 0
      },
      {
        "id": "guest_f1",
        "name": "F1",
        "initialRating": 1000,
        "rating": 997.703,
        "ratedGamesPlayed": 2
      },
      {
        "id": "guest_kim",
        "gone": true
      }
    ],
    "accounts": [
      {
        "id": "acc_riley",
        "rating": 1180.768,
        "ratedGamesPlayed": 1
      },
      {
        "id": "acc_sam",
        "rating": 1000,
        "ratedGamesPlayed": 0
      }
    ]
  }
};
