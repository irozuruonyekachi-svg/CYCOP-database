# Pycop Church App - Development Guide

This guide documents the architecture, setup, and development workflow for the Cycop Church App. The application is a Single Page Application (SPA) built with Google Apps Script (backend) and HTML/Bootstrap (frontend), using Google Sheets as a relational database.

## 🏗 Project Architecture

### Tech Stack
- **Backend**: Google Apps Script (GAS)
- **Database**: Google Sheets (`SPREADSHEET_ID: 1EITAFaFqcjSuhwvVxcBXMg1Lx9fU7vaNVcQZK0KeW6g`)
- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **UI Framework**: Bootstrap 5.3 + Bootstrap Icons
- **Tooling**: Clasp (Command Line Apps Script Projects) for local development

### File Structure
| File | Type | Description |
|------|------|-------------|
| `Code.js` | Server | Main backend logic. Handles routing (`doGet`), includes, and all database interactions (`SpreadsheetApp`). |
| `Index.html` | Client | Main entry point. Contains the HTML structure, views, and modal definitions. |
| `JavaScript.html` | Client | Client-side logic. Handles state, UI switching, event listeners, and calls to server-side functions via `google.script.run`. |
| `Stylesheet.html` | Client | Custom CSS styles included in the head of `Index.html`. |
| `appsscript.json` | Config | Manifest file defining project settings, scopes, and execution permissions. |
| `.clasp.json` | Config | Clasp configuration linking local files to the remote Google Script project. |

---

## 💾 Database Schema (Google Sheets)

The application uses a single Google Sheet as a database with multiple tabs acting as tables.

### 1. `Users` Sheet
Stores administrative users who can access the app.
| Col Index | Header | Description |
|-----------|--------|-------------|
| 0 (A) | Username | distinct username |
| 1 (B) | Password | Plaintext password (in current implementation) |
| 2 (C) | Role | e.g., Admin, User |
| 3 (D) | AssignedUnit | Unit the user manages |
| 4 (E) | FullName | Display name |
| 5 (F) | UserID | Unique ID for linking to logs |

### 2. `Members` Sheet
Main directory of church members.
- **Key Columns**:
    - `MemberID` (Col B): Unique ID (e.g., M001). Generated incrementally.
    - `FirstName`, `LastName`, `Phone`, `Address`, etc.
    - **Status Fields**: `ProgressionStatus` (Member, Steward, etc.), `RelationshipStatus`, `CareerStatus`.
    - **New Fields**: `SpiritualGrowth` (Col P), `District` (Col Q), `CurrentLocation` (Col R).

### 3. `Logs` Sheet
Records care and disciplinary logs for members.
- **Columns**: `LogID`, `LogTimeStamp`, `MemberID`, `LoggedByUserID`, `LogType`, `PrivacyLevel`, `Content`.

### 4. `ActivityLog` Sheet
Records church events and activities.
- **Columns**: `EntryTimeStamp`, `ActivityID`, `ActivityDate`, `ActivityType`, `Purpose`, `Agenda`, `Comment`, `Attendance`, `Challenge`, `LoggedByUserID`.

### 5. `Config` Sheet
Configuration for dropdown menus. 
- **Structure**: Row 1 contains Headers (Categories like "RelationshipStatus"). Columns below contain valid options.
- **Frontend**: Loaded dynamically via `getConfigData()` and mapped to `<select>` elements with `data-config` attributes.

---

## 🛠 Setup & Installation

To develop locally, you need [Node.js](https://nodejs.org/) and [Clasp](https://github.com/google/clasp) installed.

1.  **Install Clasp** (if not already installed):
    ```bash
    npm install @google/clasp -g
    ```

2.  **Login to Google**:
    ```bash
    clasp login
    ```

3.  **Clone Project** (if starting fresh, otherwise skip):
    ```bash
    clasp clone "1dtTmMMkENbWw8j1TY6p9QJxemqJQNNgrfI2dtehSrxjfH6A0HL05ZeHi"
    ```

4.  **Local vs Cloud Sync**:
    - **Pull** changes from Google: `clasp pull`
    - **Push** changes to Google: `clasp push`
    - **Watch** for changes: `clasp push --watch`

---

## 💻 Development Workflow

### Frontend Development
The frontend is a Single Page Application (SPA).
- **Views**: Managed by `switchView(viewId)` in `JavaScript.html`. Elements are toggled using the `.d-none` Bootstrap class.
- **Modals**: Uses Bootstrap Modals (`editMemberModal`, `editLogModal`).
- **Data Attributes**: `data-config="ConfigName"` is used on `<select>` elements to auto-populate options from the `Config` sheet.

### Backend Development
Located in `Code.js`.
- **`doGet()`**: Serves the `Index.html`.
- **`include(filename)`**: Helper to inject HTML content from other files.
- **CRUD Operations**: Functions like `addNewMember`, `updateMemberDetails`, `saveLog` interact directly with Sheets.
- **Dates**: Dates are typically converted to native JS Date objects before writing to sheets.

### Adding a New Feature
1.  **Database**: Add necessary columns to the Google Sheet or keys to `Config` sheet.
2.  **Backend**: Add a function in `Code.js` to handle the data (e.g., `function saveNewFeature(data) {...}`).
3.  **Frontend**:
    - Create the HTML View in `Index.html`.
    - Add JS logic in `JavaScript.html` to collect data and call `google.script.run.saveNewFeature(data)`.

---

## 🚀 Deployment

1.  **Push Code**:
    ```bash
    clasp push
    ```
2.  **Deploy New Version**:
    ```bash
    clasp deploy --description "v1.0.1 - Added new feature"
    ```
3.  **Open Web App**:
    ```bash
    clasp open --webapp
    ```

## ⚠️ Important Notes
- **Timezone**: Set to `Africa/Lagos` in `appsscript.json`.
- **Permissions**: The script runs as the `USER_DEPLOYING` and allows access to `ANYONE_ANONYMOUS`. This means any user with the link can access the deployed app, but the internal login system restricts actual usage.
- **Row Indexing**: Remember `AppScript` is 1-indexed for Rows and Columns, while JS arrays are 0-indexed.
