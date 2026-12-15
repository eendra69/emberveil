export const RULES_HTML = `<div class="rules">
<p>Lead your hero across the realm of Emberveil. <b>The first hero to earn 8 valor wins.</b> Valor comes from completing quests and claiming lair trophies.</p>
<h4>Your turn, in four phases</h4>
<p><b>1 · Move.</b> Roll the movement die. The number is how far you may move. The bolts are your <b>energy</b> for playing ability cards this turn. Each card name can be played only once per turn, even if you hold two copies. Click a glowing space, or stay put. Movement cards and Swiftness potions add steps.</p>
<p><b>2 · Explore.</b> If your space hides <b>discoveries</b> (teal ? tokens), reveal them all. Some you keep for later, some bite. Otherwise you use the space's <b>resource</b>: scroll, tome, remedy, gryphon roost, bazaar or quest board.</p>
<p><b>3 · Challenge.</b> Outside cities you must fight. Face a foe waiting on your space (an undefeated marker, a lair boss or a camp), or draw a challenge card matching the zone's colour. Instead, you may duel a rival hero who shares your space.</p>
<p><b>4 · Maintain.</b> Quests that need you to travel to, or collect at, your space are checked now. Equip a weapon and armour from your bag.</p>
<h4>Combat</h4>
<p>Before rolling, play combat cards with your energy. Both sides then roll a die. If a side's roll lands on a trigger face (★ counts as 6), its power fires. In the <b>ranged step</b>, ranged attackers strike first, unless the foe has <b>first strike</b>: a first striker always resolves before a foe without it, even a melee hero against a ranged foe. If both survive, <b>melee</b> attackers strike. A strike hits when <b>die + attack ≥ the target's defense</b>, and deals its damage value. One damage defeats an encounter. A hero falls when damage reaches their health.</p>
<p>Win and you take the foe's loot. If neither side falls, the foe stays on the board as an <b>undefeated</b> marker. <span style="color:#ff8f78">Red-ringed aggro</span> markers stop movement and must be fought.</p>
<h4>Growing stronger</h4>
<p>The zone colours <b>Grey → Green → Yellow → Red</b> are levels. You may only enter zones of your level or lower; cities are always open. You level up by beating 4 foes at or above your level, or by defeating the lair bosses Mirefang, Gnarlbark and Khaz. Each level heals you, draws 3 cards and raises your stats. Vaelthrax, the Cinder Wyrm, guards a 2-valor trophy.</p>
<h4>Weapons, armour and potions</h4>
<p>Loot goes to your bag. In the <b>Maintain</b> phase, click an item to equip it as your weapon or armour, or click it again to take it off. An item's coloured stripe is its level: you can only equip items of your level or lower.</p>
<p>Each hero can only use certain kinds of gear:</p>
<table class="gear-table">
<tr><th>Hero</th><th>Weapons</th><th>Armour</th></tr>
<tr><td>Kaelen</td><td>blade, axe</td><td>cloth, leather, mail, plate</td></tr>
<tr><td>Sera</td><td>staff</td><td>cloth</td></tr>
<tr><td>Oriel</td><td>staff, bow</td><td>cloth, leather</td></tr>
<tr><td>Aldric</td><td>blade, axe</td><td>mail, plate</td></tr>
<tr><td>Hadrik</td><td>staff</td><td>cloth</td></tr>
<tr><td>Torvald</td><td>axe, blade</td><td>leather, mail</td></tr>
<tr><td>Nyx</td><td>bow, blade</td><td>cloth, leather</td></tr>
<tr><td>Grimma</td><td>staff</td><td>cloth</td></tr>
<tr><td>Saelith</td><td>blade, axe</td><td>leather, mail</td></tr>
<tr><td>Ysolde</td><td>blade, axe</td><td>mail, plate</td></tr>
</table>
<p>An equipped weapon replaces your hero's base attack and attack type; armour replaces base defense. Bag items such as charms and pouches cannot be equipped; some work just by being carried once your level reaches the item's level, and all of them can be drunk as potions.</p>
<p><b>Potions.</b> Any item can be discarded and drunk as one of the potions marked on it: <span style="color:#ff8a7a">Health</span> heals 1, <span style="color:#7cb4ff">Mana</span> gives +1 energy, <span style="color:#7fe08f">Swiftness</span> gives +1 move. Health and Swiftness work in your Move phase; Mana also works during a fight. The item is gone once drunk.</p>
<h4>Hero techniques</h4>
<p><b>Vow.</b> A Vow card stays in force after you play it and helps in every fight. Only one Vow can be active: a new one replaces the old. <b>Form.</b> Some heroes can change form, for example Ursine form: melee, +2 defense, +1 damage, until they switch back. A defeated hero loses their Vow and Form. <b>Retaliate.</b> Whoever hits you takes that much damage back, even if that blow fells you; shield cards ("ignore damage") also soak it, and one point is enough to defeat an encounter. <b>Evade.</b> Skip every fight on the space where you end this turn, aggro foes included. <b>Hex.</b> Strike the nearest rival (or every rival) within a few spaces with damage or lost cards. Rivals in a city are safe. <b>Attach.</b> The card binds to your weapon or armour and lasts while that item stays equipped. <b>Break off.</b> Before the roll, end the fight: nobody is hurt and the foe stays on the board. <b>Fortify.</b> +1 max health until you are defeated. <b>Faith</b> (Hadrik): discard a bag item to light a lantern; while lit, one combat roll of 2 may become a 4. <b>Frenzy</b> (Ysolde): at the start of every fight choose Steady, or +1 attack, −1 defense, +1 damage (Yellow+: +2 attack, −2 defense). Each new hero also adds their own foes, quests and discoveries to the game, but only when that hero is playing.</p>
<h4>Falling</h4>
<p>A defeated hero returns to the nearest city fully healed, but loses tempo. A hero who wins a duel may take one item from the loser's bag.</p>
<h4>Controls</h4>
<p>Drag to pan, scroll or pinch to zoom, right-drag to rotate. <b>Space</b> confirms, <b>S</b> stays, <b>O</b> or the map button resets the board to its default view, <b>M</b> mutes, <b>Esc</b> pauses. Hover a space, card or item for details.</p>
<p><b>Read a card up close:</b> press and hold a card in your hand (finger or mouse) to see it enlarged; let go to close it without playing it. A quick tap or click plays the card.</p>
<p><b>Hero figures:</b> the pause menu switches heroes on the board between 3D miniatures and flat standees. Standees are lighter on older phones.</p>
</div>`;
