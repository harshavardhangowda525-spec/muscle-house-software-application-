# Client acceptance checklist

Gym: ____________________  Date: ____________  Installed by: ____________________

## Installation
- [ ] Node.js installed; `setup.bat` completed without errors
- [ ] Data folder outside the app folder (`GYM_OS_DATA_DIR`), access restricted to the Gym OS Windows account
- [ ] Owner account created by the owner (no shared/default passwords); staff accounts created
- [ ] Reception PC has a reserved/static IP: ______________
- [ ] Firewall rule added (Private network, local subnet only); Wi-Fi profile set to Private
- [ ] No router port forwarding or public tunnel exists
- [ ] Auto-start installed (if approved); PC set to never sleep
- [ ] Device encryption (BitLocker) enabled or declined: ______

## Tablet
- [ ] Kiosk opens at `http://<ip>:3000/kiosk` and is added to the home screen
- [ ] Screen pinning / Guided Access enabled with a PIN known only to staff
- [ ] Landscape and portrait layouts checked

## Configuration
- [ ] Gym name, logo, colours, address, contact, PDF footer configured
- [ ] Real membership plans and prices entered and checked on the kiosk
- [ ] Registration form fields reviewed — only necessary fields enabled
- [ ] Minors policy set (off / guardian consent)
- [ ] **Official terms and conditions published** (version ______, effective ______)
- [ ] Payment mode configured; ₹1 test QR scanned with GPay ☐ PhonePe ☐ Paytm ☐ BHIM ☐; one ₹1 test payment verified

## Workflows (perform each once)
- [ ] New registration → QR → I have paid → staff verifies → membership Active, PDF shows PAYMENT VERIFIED
- [ ] Pay later → appears under Pending payment → paid at desk → verified as Cash
- [ ] Enquiry → reference shown → Already Enquired with mobile + reference → continue → payment
- [ ] Wrong reference refused; repeated attempts blocked
- [ ] Inactivity warning appears and the form clears
- [ ] Enquiry PDF and membership PDF previewed, downloaded and printed on A4
- [ ] Reject payment with reason; cancellation with reason; audit log shows both

## Data protection & backup
- [ ] Demo data removed (`init-production.bat`) or production data folder used
- [ ] External backup folder configured and a backup copied there
- [ ] Backup validated; restore drill performed on a spare machine or demo install
- [ ] Owner understands: backups on the same PC do not protect against PC failure

## Handover
- [ ] Administrator guide, deployment guide and backup guide handed over
- [ ] Known limitations explained (manual payment verification, PC must be on)

Client signature: ____________________   Infinity Web & Apps: ____________________
