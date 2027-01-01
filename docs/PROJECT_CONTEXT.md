# Classora | ECE-B seminar presentations

Manesh Katthi is building a site for ECE-B at CMR College of Engineering and Technology. Students upload subject-wise PDF, PPT or PPTX files before class. Anyone in the class can open a classmate’s presentation on a Teachmint X smart board using Chrome.

## Starting point

The repository contains two React portals, an Express backend and four Supabase migrations. See the [README](../README.md) for the current setup and the [integration checklist](SUPABASE_CHECKLIST.md) for outstanding validation.

## Priorities

1. Keep the existing student UI and open roll-number workflow. No student password or upload PIN. A selected roll number is a label, never verified identity.
2. Let students present in any order. The CR manages topics, uploads and seminar records. Keep Admin work minimal.
3. Stay within free hosting allowances. Candidate stack includes Node/Express on Render or Vercel, Supabase Postgres, private Storage and Auth for management. Verify current quotas before deployment.
4. Preserve class access while keeping management actions protected. Confirm how the class link is distributed. An unauthenticated link may also work for anyone it is forwarded to.

## Questions for the audit

The Admin scope is settled. [The four-card specification](FEATURES.md#admin) supersedes all broader Admin proposals, including older dashboard and reset tasks. Admin does not inherit CR privileges. First-Admin provisioning stays outside the portal.

Check how the UI handles replacement uploads, roll-number suffixes, roster changes, topic publication and subject locks. Confirm whether Admin deletion includes self-removal and how the first Admin is created. Recommend defaults for unresolved choices without silently changing the workflow.
