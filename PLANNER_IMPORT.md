# Using the local planner

To open an existing LifeAxis export, go to **Settings → Import a LifeAxis backup**, select the JSON file and review the record counts. **Restore as new workspace** keeps the original workspace available. Backups contain unencrypted personal data. Keep them private.

## Add material to your current workspace

1. In **Study → Import source**, select the CAREER folder. Review the roadmap list, skipped duplicates and counts. Download the recovery snapshot, then choose **Import new records**.
2. Choose the dated study-plan HTML separately. Review the track names, dates and estimates. Download the new recovery snapshot before importing. Repeating the same import leaves existing progress intact.
3. Use **Career** to find companies, roles, interviews or routines. **Projects** opens the idea bank. In **Study**, select a roadmap, search its contents and open an item. **Schedule this item** makes a linked task. Completion and study mastery are tracked separately.
4. In **Calendar → Daily targets**, jump to a date, filter by track and expand **Details**. Use **Set time** for an existing target or **Add work** for something new. Each weekend has a project or research shortcut. Choose **Preview time slots** to review suggestions against your availability.

The folder reader extracts planning content from supported dashboards. It does not run embedded applications or transfer progress held in their browser storage. The four images and student lookup are available under **Private references** while the folder is selected. Select the folder again to reopen them without committing another import.

## Schedule CSV

```csv
title,date,category,duration_min,start_time,end_time,description,source_key
Review notes,2027-01-04,Study,30,,,List open questions,demo-review
Practice presentation,2027-01-05,Projects,45,15:00,15:45,Rehearse slides,demo-talk
```

Use a distinct stable source key for repeated titles. Dates use the workspace time zone. Date-only targets leave calendar time free. HTML track estimates are editable defaults of 120 minutes for GATE, 90 for AI/ML, system design and DSA, and 60 for full stack and cloud.
