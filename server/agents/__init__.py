from . import command, fire, logistics, medical, rescue, scout, shelter


POLICIES = {
    'scout': scout.scout,
    'command': command.command,
    'fire': fire.fire,
    'logistics': logistics.logistics,
    'rescue': rescue.rescue,
    'medical': medical.medical,
    'shelter': shelter.shelter,
}
