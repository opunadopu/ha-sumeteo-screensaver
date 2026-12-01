# SuMeteo sat za Home Assistant

Screensaver za telefon ili tablet. Nebo prati vreme, danju se vidi prognozirani maksimum, a noću faza Meseca i koliko dana ostaje do punog Meseca.

![Dnevni i noćni izgled screensavera](pregled.jpg)

## Postavljanje

1. Preuzmi repozitorijum preko **Code → Download ZIP**. Kopiraj ceo folder `weather-clock` u HA folder `/config/www/`. Ako si upravo napravio `www`, restartuj HA.
2. U **Podešavanja → Kontrolne table → ⋮ → Resursi** dodaj `/local/weather-clock/weather-clock.js` kao **JavaScript module**. Ako ne vidiš Resurse, uključi napredni režim u profilu. [HA uputstvo](https://contributors.home-assistant.io/frontend/custom-ui/resources/)
3. Dodaj panel prikaz i u njegov YAML nalepi priloženi primer. U `entities` upiši svoje nazive iz **Developer tools → States**. [Primer prikaza](primer-prikaza.yaml)
4. Ako koristiš **Kiosk Satellite**, u **Screensaver → Home Assistant Dashboard → Dashboard view** izaberi **Sat**.

## Podaci

| Za prikaz | Šta koristi |
|---|---|
| Trenutno vreme | SuMeteo temperatura, opis ili ikona neba, vlažnost, brzina i smer vetra, pritisak. Trenutne padavine dopunjuju prikaz kiše. |
| Sunce i Mesec | Izlazak i zalazak iz `sun.sun` ili proračuna iz HA lokacije. Fazu Meseca i sledeći pun mesec kartica računa sama. |
| UV i vazduh | Opcioni UV senzor od 20. aprila do 20. septembra. U ostatku godine prikazuje se brojčani US AQI, ako je podešen. |
| Prognoza i alarm | Opcioni `weather.*` sa dnevnom prognozom za „Danas do“ i regionalni Meteoalarm `binary_sensor.*` za aktivna upozorenja. |

Opcione stavke koje nemaš ostavi na `null`. Kartica koristi postojeću HA prijavu.
