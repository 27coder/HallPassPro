# Guide for admins

The same for all three versions. Where one is different, it says so.

## Passes & Overrides

Shows every pass from today. **Show older passes** loads earlier days, 25 at a time.

- **Override** changes a pass. You always give a reason. The teacher can read it, and where students log in, the student too. It also goes in the audit log.
- **Recall** tells the student to come back now. A member of staff has to confirm that they did.
- Reopening a closed pass starts its timer again. It isn't possible while the student has another open pass.
- **Not confirmed** means that a pass was still open when the day ended. Nobody said that the student came back. If you find out that they did, use Override.

## Students & Holds

- **Add Student**, or **Import CSV** for a whole list. The import first shows what will happen with every row. Nothing is saved until you press Import.
- **Place Hold** stops new passes for a student. It can end by itself at a time you choose. Keep the reason short, with no medical details:
  the student's teacher can read it, and where students log in, the student too.
- **Edit** changes the name, grade or teacher. Nobody is ever deleted, because old passes stay. Use **Deactivate** when a student leaves.

The first row of the CSV file has the column names, in any order:

| Version | Needed | Optional |
| --- | --- | --- |
| TA | `Name`, `Student ID` | `Grade`, `Teacher email` |
| STA and STDA | `Name`, `Student Email` | `Grade`, `Teacher email` |

`First name` and `Last name` can take the place of `Name`. Importing the same file again changes nothing, and an empty cell never erases anything. Add teachers
before you import their students.

**STA and STDA:** new students get a one-time password. After an import you get them as a file, once. Hand them out, then delete the file. They work for 90 days, so don't import long before the first day. After that,
an admin has to reset them one by one.

## Staff

- **Add Staff** shows a one-time password, once. It works for 7 days, and the new person chooses their own at the first login.
- Someone forgot theirs? **Edit**, then **Reset password**.
- Someone is locked after too many wrong tries? **Edit**, then **Unlock**. On a browser where they have logged in before, they can still get in.
- You can't deactivate yourself or change your own role, so there is always an admin. Have at least two.

## Destinations

The places that people choose with one tap.

**STDA:** each one is a desk with a room, a limit for how many students can be there at once, and a longest visit. **Close** stops new passes. A desk can only be
removed when nobody works there and no pass to it is open.

## Insights & Audit Log

Pick the days at the top. Days and hours follow the school's clock. The audit log keeps who did what: every approval, override, hold, and change to a person. It shows the same days. Search for a
person or a word, and use **Show older entries** to go back.
