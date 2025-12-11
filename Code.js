// REPLACE WITH YOUR SPREADSHEET ID IF NOT BOUND TO THE SHEET
const SPREADSHEET_ID = "1EITAFaFqcjSuhwvVxcBXMg1Lx9fU7vaNVcQZK0KeW6g";

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Pycop Church App')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * --- AUTHENTICATION ---
 */
function attemptLogin(username, password) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const userSheet = ss.getSheetByName("Users");
  const data = userSheet.getDataRange().getValues();

  // Skip header, find user
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    // Col 0 = Username, Col 1 = Password
    if (row[0] === username && row[1].toString() === password.toString()) {
      return {
        success: true,
        user: {
          username: row[0],
          role: row[2],
          assignedUnit: row[3],
          fullName: row[4],
          userId: row[5]
        }
      };
    }
  }
  return { success: false, message: "Invalid credentials" };
}

function getUserInfo(userId) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const userSheet = ss.getSheetByName("Users");
  const data = userSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    // UserID is Col 5 (Index 5)
    if (data[i][5] === userId) {
      return {
        username: data[i][0],
        role: data[i][2], // Role
        assignedUnit: data[i][3], // Assigned Unit
        fullName: data[i][4],
        userId: data[i][5]
      };
    }
  }
  return null;
}

/**
 * --- DATA FETCHING ---
 */
function getDashboardData() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const memSheet = ss.getSheetByName("Members");
  const data = memSheet.getDataRange().getValues();
  const headers = data[0];
  const members = [];

  // Map rows to objects
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    let member = {};
    headers.forEach((h, index) => {
      // Format dates nicely for JSON
      if (row[index] instanceof Date) {
        member[h] = row[index].toLocaleDateString();
      } else {
        member[h] = row[index];
      }
    });
    members.push(member);
  }

  return members;
}

function getMemberDetailsAndLogs(memberId, requestingUserId) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // 0. Get Requesting User Info
  const requestor = getUserInfo(requestingUserId);
  if (!requestor) throw new Error("Unauthorized");

  // 1. Get Member Info
  const memSheet = ss.getSheetByName("Members");
  const memData = memSheet.getDataRange().getValues();
  const memHeaders = memData[0];
  let memberObj = null;

  for (let i = 1; i < memData.length; i++) {
    if (memData[i][1] == memberId) { // Col 1 is MemberID
      memberObj = {};
      memHeaders.forEach((h, idx) => {
        memberObj[h] = (memData[i][idx] instanceof Date) ? memData[i][idx].toLocaleDateString() : memData[i][idx];
      });
      break;
    }
  }

  if (!memberObj) return { member: null, logs: [] };

  // --- NEW: Create User ID -> Name Mapping ---
  const userSheet = ss.getSheetByName("Users");
  const userData = userSheet.getDataRange().getValues();
  const userMap = {};

  // Users Sheet Columns: Username, Password, Role, AssignedUnit, FullName, UserID
  // FullName is Index 4, UserID is Index 5
  for (let i = 1; i < userData.length; i++) {
    const uName = userData[i][4];
    const uId = userData[i][5];
    if (uId) userMap[uId] = uName;
  }
  // -------------------------------------------

  // 2. Get Related Logs & FILTER BASED ON ROLE
  const logSheet = ss.getSheetByName("Logs");
  const logData = logSheet.getDataRange().getValues();
  // Headers: LogID, LogTimeStamp, MemberID, LoggedByUserID, LogType, PrivacyLevel, Content
  const logs = [];

  // Helpers for permissions
  const role = (requestor.role || "").toLowerCase().trim();
  const memberUnits = (memberObj.Unit || "").toString();
  const userUnit = (requestor.assignedUnit || "").toString();

  // "Generals" -> Check if member is in assigned unit
  // Note: memberUnits is likely comma separated "Choir, Ushering". 
  // We check if userUnit interacts with memberUnits.
  // Assuming userUnit is a single unit for now based on CSV structure, but could be safe with includes.
  const isMemberInUserUnit = memberUnits.includes(userUnit);

  // Start from 1 to skip header
  for (let i = 1; i < logData.length; i++) {
    if (logData[i][2] == memberId) {

      const loggerId = logData[i][3];
      const privacy = logData[i][5];

      let canView = false;

      // RULE: General Log -> All Members
      if (privacy === "General") {
        canView = true;
      }
      // RULE: Confidential Log
      else if (privacy === "Confidential") {
        if (role === 'generals') {
          // Only members in assigned unit
          if (isMemberInUserUnit) canView = true;
        } else {
          // coordinator, admin central, pastoral core -> All Members
          canView = true;
        }
      }
      // RULE: Private Log -> Only log inputted by user
      else if (privacy === "Private") {
        if (loggerId === requestingUserId) canView = true;
      }

      if (canView) {
        // Resolve Name from Map, or fallback to ID if not found
        const loggerName = userMap[loggerId] || loggerId;

        logs.push({
          logId: logData[i][0],
          timestamp: (logData[i][1] instanceof Date) ? logData[i][1].toLocaleString() : logData[i][1],
          logger: loggerName, // Now sending the Name instead of the ID
          type: logData[i][4],
          privacy: logData[i][5],
          content: logData[i][6],
          loggedByUserId: loggerId // Send back so UI can determine Edit/Delete buttons
        });
      }
    }
  }

  // Sort logs by date desc
  logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return { member: memberObj, logs: logs };
}

function getConfigData() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const configSheet = ss.getSheetByName("Config");

  // Get all data
  const data = configSheet.getDataRange().getValues();

  // Row 1 contains the Headers (Keys)
  const headers = data[0];

  const config = {};

  headers.forEach((header, colIndex) => {
    // Trim spaces to ensure " Spiritual Growth " becomes "Spiritual Growth"
    const cleanHeader = header.toString().trim();

    if (cleanHeader) {
      config[cleanHeader] = [];
      // Loop through the rest of the rows to get options
      for (let i = 1; i < data.length; i++) {
        const val = data[i][colIndex];
        // Only add if not empty
        if (val !== "" && val !== null) {
          config[cleanHeader].push(val);
        }
      }
    }
  });

  return config;
}

/**
 * --- WRITES ---
 */
function addNewMember(formObj) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const memSheet = ss.getSheetByName("Members");

  // Generate ID
  const data = memSheet.getDataRange().getValues();
  let maxId = 0;
  for (let i = 1; i < data.length; i++) {
    let idStr = (data[i][1] || "").toString();
    let num = parseInt(idStr.replace("M", ""), 10);
    if (!isNaN(num) && num > maxId) maxId = num;
  }

  const newIdNum = maxId + 1;
  const newMemberId = "M" + newIdNum.toString().padStart(3, '0');
  const now = new Date();

  // MAPPING TO COLUMNS:
  // A: DateAdded, B: MemberID, C: FirstName, D: LastName, E: Gender, 
  // F: Phone, G: Email, H: Address, I: Birthday, J: Relationship, 
  // K: Progression, L: Career, M: Unit, N: AddedBy, O: JoinedChurch
  // P: SpiritualGrowth, Q: District, R: CurrentLocation

  const newRow = [
    now,                        // A
    newMemberId,                // B
    formObj.firstName,          // C
    formObj.lastName,           // D
    formObj.gender,             // E
    formObj.phone,              // F
    formObj.email,              // G
    formObj.address,            // H
    formObj.birthday,           // I
    formObj.relStatus,          // J
    formObj.progStatus,         // K
    formObj.careerStatus,       // L
    formObj.unit,               // M
    formObj.assignedTo,         // N
    now,                        // O (Joined Church Default)
    formObj.spiritualGrowth,    // P (New)
    formObj.district,           // Q (New)
    formObj.currentLocation     // R (New)
  ];

  memSheet.appendRow(newRow);
  return { success: true, newId: newMemberId };
}

function saveLog(logData) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // AUTH
  const requestor = getUserInfo(logData.requestingUserId);
  if (!requestor) return { success: false, message: "Unauthorized" };

  // Force UserID validation
  logData.userId = requestor.userId;

  const logSheet = ss.getSheetByName("Logs");

  const logId = "L" + new Date().getTime(); // Simple ID generation
  const now = new Date();

  // Columns: LogID, LogTimeStamp, MemberID, LoggedByUserID, LogType, PrivacyLevel, Content
  logSheet.appendRow([
    logId,
    now,
    logData.memberId,
    logData.userId,
    logData.type,
    logData.privacy,
    logData.content
  ]);

  return { success: true };
}

/**
 * --- ACTIVITY LOGGING ---
 */
function saveActivity(formObj) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName("ActivityLog");

  // Generate ID
  const newId = "ACT" + new Date().getTime();
  const now = new Date();

  // DATA STRUCTURE MAPPING:
  // Col A: EntryTimeStamp
  // Col B: ActivityID
  // Col C: ActivityDate
  // Col D: ActivityType
  // Col E: Purpose
  // Col F: Agenda
  // Col G: Comment
  // Col H: Attendance
  // Col I: Challenge
  // Col J: LoggedByUserID

  sheet.appendRow([
    now,                  // A
    newId,                // B
    formObj.date,         // C
    formObj.type,         // D
    formObj.purpose,      // E
    formObj.agenda,       // F
    formObj.comment,      // G
    formObj.attendance,   // H
    formObj.challenge,    // I
    formObj.userId        // J
  ]);

  return { success: true, id: newId };
}

/**
 * --- EDIT & DELETE OPERATIONS ---
 */

function updateMemberDetails(formObj) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // AUTH CHECK
  const requestor = getUserInfo(formObj.requestingUserId);
  if (!requestor) return { success: false, message: "Unauthorized" };
  const role = (requestor.role || "").toLowerCase().trim();
  const userUnit = (requestor.assignedUnit || "").toString();

  const sheet = ss.getSheetByName("Members");
  const data = sheet.getDataRange().getValues();
  const headers = data[0]; // To map field names if needed

  // Find the row by MemberID (Col B / Index 1)
  for (let i = 1; i < data.length; i++) {
    if (data[i][1] == formObj.memberId) {
      const rowIdx = i + 1; // 1-based row index for writing
      const currentMemberUnit = (data[i][12] || "").toString(); // Col M is index 12

      // --- PERMISSION CHECKS ---
      const isMemberInUserUnit = currentMemberUnit.includes(userUnit);

      // 1. UNIT RESTRICTION FOR GENERALS
      // "Edit: Only members in assigned unit"
      if (role === 'generals' && !isMemberInUserUnit) {
        return { success: false, message: "Permission Denied: You can only edit members in your assigned unit." };
      }

      // 2. FIELD RESTRICTIONS
      // We will selectively update fields based on what is allowed.
      // Re-constructing the update arrays carefully.

      /*
        Row Data Indices (0-based from data array):
        3: FirstName, 4: LastName, 5: Gender, 6: Phone, 7: Email, 8: Address, 9: Birthday
        10: RelStatus, 11: ProgStatus, 12: CareerStatus, 13: Unit
        16: SpiritualGrowth, 17: District, 18: CurrentLocation (Col Q, R, S... wait. Col P, Q, R)
        
        Let's re-verify Col P, Q, R indices.
        A=0, B=1, ... M=12. N=13, O=14.
        P(15) = SpiritualGrowth. Q(16) = District. R(17) = CurrentLocation.
        My previous code said: "getRange(rowIdx, 16, 1, 3)" -> Columns 16, 17, 18 (1-based) -> P, Q, R. Correct.
        Indices in data[] are 15, 16, 17.
      */

      // Allowed flags
      let allowBasic = true; // Name, Phone, Email, Address, Birthday
      let allowRel = true;
      let allowProg = true;
      let allowCareer = true;
      let allowUnit = true;
      let allowGrowth = true;
      let allowDistrict = true;
      let allowLocation = true;

      // Apply CSV Rules
      if (role === 'administrative central') {
        allowGrowth = false;      // "Change Spiritual Growth: Disable"
        allowRel = false;         // "Change Relationship Status: Disable"
        allowDistrict = false;    // "Change District: Disable"
      } else if (role === 'pastoral core') {
        allowUnit = false;        // "Add or remove Unit: Disable"
      } else if (role === 'generals') {
        allowProg = false;        // "Change Progression Status: Disable"
        allowGrowth = false;      // "Change Spiritual Growth: Disable"
        allowUnit = false;        // "Add or remove Unit: Disable"
      }

      // We fetch current values to preserve them if not allowed to change
      const currentBasic = data[i].slice(3, 10); // Indices 3-9: FName, LName, Gender, Phone, Email, Address, Birthday
      const currentRel = data[i][10];
      const currentProg = data[i][11];
      const currentCareer = data[i][12];
      const currentUnit = data[i][13]; // Wait, M is 12. 
      // Let's count again carefully.
      // A(0), B(1), C(2), D(3), E(4), F(5), G(6), H(7), I(8), J(9), K(10), L(11), M(12)
      // C=FirstName (2). 
      // My previous code: "range1.setValues([[ formObj.firstName... ]])" 
      // "getRange(rowIdx, 3, 1, 11)" -> Starts at Col 3 (C). 11 cols -> C, D, E, F, G, H, I, J, K, L, M.
      // Indices 2 to 12. 
      // So data[i][2] is FirstName. data[i][12] is Unit.

      const currentRow = data[i];

      // Prepare Values to Write
      const newBasic = allowBasic ? [
        formObj.firstName, formObj.lastName, formObj.gender,
        formObj.phone, formObj.email, formObj.address, formObj.birthday
      ] : currentRow.slice(2, 9); // Preserve 2-8

      const newRel = allowRel ? formObj.relStatus : currentRow[9];
      const newProg = allowProg ? formObj.progStatus : currentRow[10];
      const newCareer = allowCareer ? formObj.careerStatus : currentRow[11]; // L
      const newUnit = allowUnit ? formObj.unit : currentRow[12]; // M

      // Bulk Update C-M (Cols 3-13)
      const range1 = sheet.getRange(rowIdx, 3, 1, 11);
      // Construct array: 7 basic + 1 rel + 1 prog + 1 career + 1 unit = 11 items.
      const vals1 = [...newBasic, newRel, newProg, newCareer, newUnit];
      range1.setValues([vals1]);

      // Update P-R (Cols 16-18) -> SpiritualGrowth, District, CurrentLocation
      // Indices 15, 16, 17
      const newGrowth = allowGrowth ? formObj.spiritualGrowth : currentRow[15];
      const newDistrict = allowDistrict ? formObj.district : currentRow[16];
      const newLocation = allowLocation ? formObj.currentLocation : currentRow[17];

      const range2 = sheet.getRange(rowIdx, 16, 1, 3);
      range2.setValues([[newGrowth, newDistrict, newLocation]]);

      return { success: true };
    }
  }
  return { success: false, message: "Member not found" };
}

function updateLogEntry(logData) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // AUTH
  const requestor = getUserInfo(logData.requestingUserId);
  if (!requestor) return { success: false, message: "Unauthorized" };

  const sheet = ss.getSheetByName("Logs");
  const data = sheet.getDataRange().getValues();

  // Find Log by LogID (Col A / Index 0)
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == logData.logId) {
      const rowIdx = i + 1;
      const logOwnerId = data[i][3];
      const memberId = data[i][2]; // Need member ID for unit check if necessary

      // PERMISSION CHECK
      // 1. Ownership: Must be own log (for now, applying strict ownership per CSV "Only log inputted by user" for most)
      // "Generals" -> "Only members in assigned unit" - assuming this ADDS to ownership, or replaces it?
      // Given "Delete" is strict "Only log inputted by user", I will enforce strict ownership for Edit too.
      // If the user truly meant Generals can edit others' logs, they can clarify.

      if (logOwnerId != requestor.userId) {
        return { success: false, message: "Permission Denied: You can only edit your own logs." };
      }

      // Update: LogType(Col E), Privacy(Col F), Content(Col G)
      // Indices 5, 6, 7 (1-based)
      sheet.getRange(rowIdx, 5, 1, 3).setValues([[
        logData.type,
        logData.privacy,
        logData.content
      ]]);
      return { success: true };
    }
  }
  return { success: false, message: "Log not found" };
}

function deleteLogEntry(logId, requestingUserId) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // AUTH
  const requestor = getUserInfo(requestingUserId);
  if (!requestor) return { success: false, message: "Unauthorized" };

  const sheet = ss.getSheetByName("Logs");
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == logId) {
      const logOwnerId = data[i][3];

      // PERMISSION CHECK
      // All roles say "Delete: Only log inputted by user"
      if (logOwnerId != requestor.userId) {
        return { success: false, message: "Permission Denied: You can only delete your own logs." };
      }

      sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: false, message: "Log not found" };
}