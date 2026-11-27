# Eye Exam App: Doctor-Reviewed Prescriptions, Renewals and Pupil Distance

## Goal
Patients take vision tests at home with their camera and screen. A licensed eye doctor reviews the results and signs a glasses or contacts prescription (new or renewal). The app also measures pupil distance (PD) with the camera.

## User flows
```text
Patient: Sign up -> Health questions -> Pick: New Rx / Renewal (upload old Rx)
        -> Camera setup (distance + lighting check) -> Vision tests -> PD measurement
        -> Submit for review -> Track status -> Download signed Rx (PDF)

Doctor:  Sign in -> Review queue -> Open exam (answers, test scores, PD, old Rx)
        -> Approve with Rx values / Ask for in-person exam -> Sign
```

## Patient screens
1. Landing page that clearly says this is a screening reviewed by a doctor, not a full eye health exam.
2. Sign up / sign in.
3. Health questions: age, symptoms, eye conditions, warning signs (sudden vision loss, pain, flashes). Warning signs stop the flow and advise urgent in-person care.
4. Exam type: new glasses, new contacts, or renewal with a photo or PDF of the current prescription and contact brand.
5. Screen calibration: hold a credit card to the screen to measure real pixel size.
6. Camera distance check: face tracking measures how far the patient sits and warns when they move.
7. Vision tests, one eye at a time:
   - Visual acuity (letter chart at measured size and distance, voice or tap answers)
   - Astigmatism dial
   - Red/green duochrome
   - Contrast sensitivity
   - Near vision
   - Color vision plates
8. PD measurement: card held under the chin gives scale, eye tracking finds pupil centers; three readings averaged.
9. Review and submit, then a status page and the signed prescription PDF.

## Doctor screens
- Review queue sorted by wait time.
- Exam detail: answers, scores, PD, uploaded old prescription, flags.
- Decision: approve with sphere, cylinder, axis, add, PD (and contact base curve, diameter, brand), or refer to an in-person exam with a note.
- Signature and license number on the PDF.

## Technical details
- Stack: existing TanStack Start app with Lovable Cloud (database, sign-in, file storage).
- Camera: MediaPipe Face Landmarker (iris landmarks) in the browser for distance and PD; video never leaves the device, only numbers are saved.
- Distance: iris diameter (about 11.7 mm) gives camera-to-face distance.
- Tables: profiles, user_roles (patient, doctor, admin), exams, exam_answers, test_results, prescriptions, uploaded files in private storage. Row-level security: patients see only their own data; doctors see assigned or queued exams.
- Doctors are added by an admin; no public doctor sign-up.
- PDF prescription generated server-side after the doctor signs.
- Tests for: acuity scoring, PD averaging, warning-sign stop rules, and who can see exams.

## Things you need to provide
- Licensed eye doctors in the states you serve, and legal review (some US states restrict online refraction).
- Final wording of the medical disclaimers.

## Optional ideas
- Email notices when a prescription is ready.
- Payments per exam.
- Video call with the doctor.
