import { prisma } from "../../../../../lib/prisma";
import { getAuthenticatedChatUser } from "../../../chat/messages/route";

export async function GET(request) {
  try {
    const currentUser = await getAuthenticatedChatUser();
    if (!currentUser) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (
      !currentUser.isIt ||
      (currentUser.empLevel !== "1" && currentUser.empLevel !== "2")
    ) {
      return Response.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const empId = String(searchParams.get("empId") || "").trim();
    if (!empId) {
      return Response.json(
        { success: false, message: "Employee ID is required" },
        { status: 400 }
      );
    }

    const [ipRows, computerRows, monitorRows, peripheralRows] = await Promise.all([
      prisma.$queryRaw`
        SELECT
          LTRIM(RTRIM(ISNULL(CAST(AssetID AS NVARCHAR(100)), ''))) AS AssetID,
          LTRIM(RTRIM(ISNULL(CAST(DevType AS NVARCHAR(100)), ''))) AS DevType,
          LTRIM(RTRIM(ISNULL(CAST(SerialIp AS NVARCHAR(100)), ''))) AS SerialIp,
          LTRIM(RTRIM(ISNULL(CAST(PcName AS NVARCHAR(100)), ''))) AS PcName,
          LTRIM(RTRIM(ISNULL(CAST(PriVlan AS NVARCHAR(100)), ''))) AS PriVlan,
          LTRIM(RTRIM(ISNULL(CAST(PriIp AS NVARCHAR(100)), ''))) AS PriIp,
          LTRIM(RTRIM(ISNULL(CAST(PriMac AS NVARCHAR(100)), ''))) AS PriMac,
          LTRIM(RTRIM(ISNULL(CAST(Location AS NVARCHAR(200)), ''))) AS Location,
          LTRIM(RTRIM(ISNULL(CAST(Reason AS NVARCHAR(500)), ''))) AS Reason,
          LTRIM(RTRIM(ISNULL(CAST(Active AS NVARCHAR(20)), ''))) AS Active
        FROM IPAddress.dbo.T_Ipdetails
        WHERE LOWER(LTRIM(RTRIM(CAST(EmpID AS NVARCHAR(50))))) = LOWER(${empId})
        ORDER BY TranDate DESC, TranID DESC
      `,
      prisma.$queryRaw`
        SELECT
          LTRIM(RTRIM(ISNULL(CAST(AssetID AS NVARCHAR(100)), ''))) AS AssetID,
          LTRIM(RTRIM(ISNULL(CAST(RefNo AS NVARCHAR(100)), ''))) AS RefNo,
          LTRIM(RTRIM(ISNULL(CAST(PriIp AS NVARCHAR(100)), ''))) AS PriIp,
          LTRIM(RTRIM(ISNULL(CAST(PriMac AS NVARCHAR(100)), ''))) AS PriMac,
          LTRIM(RTRIM(ISNULL(CAST(Model AS NVARCHAR(200)), ''))) AS Model,
          LTRIM(RTRIM(ISNULL(CAST(MachineType AS NVARCHAR(100)), ''))) AS MachineType,
          LTRIM(RTRIM(ISNULL(CAST(ProductName AS NVARCHAR(200)), ''))) AS ProductName,
          LTRIM(RTRIM(ISNULL(CAST(SerialNo AS NVARCHAR(150)), ''))) AS SerialNo,
          LTRIM(RTRIM(ISNULL(CAST(CPU AS NVARCHAR(150)), ''))) AS CPU,
          LTRIM(RTRIM(ISNULL(CAST(RAMType AS NVARCHAR(100)), ''))) AS RAMType,
          LTRIM(RTRIM(ISNULL(CAST(RAMSize AS NVARCHAR(100)), ''))) AS RAMSize,
          LTRIM(RTRIM(ISNULL(CAST(VideoInterfaces AS NVARCHAR(200)), ''))) AS VideoInterfaces,
          LTRIM(RTRIM(ISNULL(CAST(SSD AS NVARCHAR(100)), ''))) AS SSD,
          LTRIM(RTRIM(ISNULL(CAST(HDD AS NVARCHAR(100)), ''))) AS HDD,
          LTRIM(RTRIM(ISNULL(CAST(GraphicCard AS NVARCHAR(200)), ''))) AS GraphicCard,
          LTRIM(RTRIM(ISNULL(CAST(OperatingSystem AS NVARCHAR(150)), ''))) AS OperatingSystem,
          LTRIM(RTRIM(ISNULL(CAST(Location AS NVARCHAR(200)), ''))) AS Location,
          LTRIM(RTRIM(ISNULL(CAST(Status AS NVARCHAR(100)), ''))) AS Status
        FROM HWMS.dbo.ComputerDetl
        WHERE LOWER(LTRIM(RTRIM(CAST(EmpID AS NVARCHAR(50))))) = LOWER(${empId})
        ORDER BY ID DESC
      `,
      prisma.$queryRaw`
        SELECT
          LTRIM(RTRIM(ISNULL(CAST(AssetID AS NVARCHAR(100)), ''))) AS AssetID,
          LTRIM(RTRIM(ISNULL(CAST(RefNo AS NVARCHAR(100)), ''))) AS RefNo,
          LTRIM(RTRIM(ISNULL(CAST(Brand AS NVARCHAR(150)), ''))) AS Brand,
          LTRIM(RTRIM(ISNULL(CAST(Model AS NVARCHAR(200)), ''))) AS Model,
          LTRIM(RTRIM(ISNULL(CAST(Size AS NVARCHAR(100)), ''))) AS Size,
          LTRIM(RTRIM(ISNULL(CAST(PanelType AS NVARCHAR(100)), ''))) AS PanelType,
          LTRIM(RTRIM(ISNULL(CAST(Resolution AS NVARCHAR(100)), ''))) AS Resolution,
          LTRIM(RTRIM(ISNULL(CAST(Interface AS NVARCHAR(150)), ''))) AS Interface,
          LTRIM(RTRIM(ISNULL(CAST(SerialNo AS NVARCHAR(150)), ''))) AS SerialNo,
          LTRIM(RTRIM(ISNULL(CAST(Location AS NVARCHAR(200)), ''))) AS Location,
          LTRIM(RTRIM(ISNULL(CAST(Status AS NVARCHAR(100)), ''))) AS Status
        FROM HWMS.dbo.MonitorDetl
        WHERE LOWER(LTRIM(RTRIM(CAST(EmpCode AS NVARCHAR(50))))) = LOWER(${empId})
        ORDER BY ID DESC
      `,
      prisma.$queryRaw`
        SELECT
          LTRIM(RTRIM(ISNULL(CAST(AssetID AS NVARCHAR(100)), ''))) AS AssetID,
          LTRIM(RTRIM(ISNULL(CAST(RefNo AS NVARCHAR(100)), ''))) AS RefNo,
          LTRIM(RTRIM(ISNULL(CAST(Brand AS NVARCHAR(150)), ''))) AS Brand,
          LTRIM(RTRIM(ISNULL(CAST(Model AS NVARCHAR(200)), ''))) AS Model,
          LTRIM(RTRIM(ISNULL(CAST(Category AS NVARCHAR(150)), ''))) AS Category,
          LTRIM(RTRIM(ISNULL(CAST(Type AS NVARCHAR(150)), ''))) AS Type,
          LTRIM(RTRIM(ISNULL(CAST(Interface AS NVARCHAR(150)), ''))) AS Interface,
          LTRIM(RTRIM(ISNULL(CAST(SerialNo AS NVARCHAR(150)), ''))) AS SerialNo,
          LTRIM(RTRIM(ISNULL(CAST(Warranty AS NVARCHAR(150)), ''))) AS Warranty,
          LTRIM(RTRIM(ISNULL(CAST(Status AS NVARCHAR(100)), ''))) AS Status
        FROM HWMS.dbo.PeripheralDetl
        WHERE LOWER(LTRIM(RTRIM(CAST(EmpCode AS NVARCHAR(50))))) = LOWER(${empId})
        ORDER BY ID DESC
      `,
    ]);

    const details = (Array.isArray(ipRows) ? ipRows : []).map((row) => ({
      assetId: String(row.AssetID || "").trim(),
      devType: String(row.DevType || "").trim(),
      serialIp: String(row.SerialIp || "").trim(),
      pcName: String(row.PcName || "").trim(),
      priVlan: String(row.PriVlan || "").trim(),
      priIp: String(row.PriIp || "").trim(),
      priMac: String(row.PriMac || "").trim(),
      location: String(row.Location || "").trim(),
      reason: String(row.Reason || "").trim(),
      active: String(row.Active || "").trim(),
    }));

    const computerDetails = (Array.isArray(computerRows) ? computerRows : []).map((row) => ({
      assetId: String(row.AssetID || "").trim(),
      refNo: String(row.RefNo || "").trim(),
      priIp: String(row.PriIp || "").trim(),
      priMac: String(row.PriMac || "").trim(),
      model: String(row.Model || "").trim(),
      machineType: String(row.MachineType || "").trim(),
      productName: String(row.ProductName || "").trim(),
      serialNo: String(row.SerialNo || "").trim(),
      cpu: String(row.CPU || "").trim(),
      ramType: String(row.RAMType || "").trim(),
      ramSize: String(row.RAMSize || "").trim(),
      videoInterfaces: String(row.VideoInterfaces || "").trim(),
      ssd: String(row.SSD || "").trim(),
      hdd: String(row.HDD || "").trim(),
      graphicCard: String(row.GraphicCard || "").trim(),
      operatingSystem: String(row.OperatingSystem || "").trim(),
      location: String(row.Location || "").trim(),
      status: String(row.Status || "").trim(),
    }));

    const monitorDetails = (Array.isArray(monitorRows) ? monitorRows : []).map((row) => ({
      assetId: String(row.AssetID || "").trim(),
      refNo: String(row.RefNo || "").trim(),
      brand: String(row.Brand || "").trim(),
      model: String(row.Model || "").trim(),
      size: String(row.Size || "").trim(),
      panelType: String(row.PanelType || "").trim(),
      resolution: String(row.Resolution || "").trim(),
      interfaceType: String(row.Interface || "").trim(),
      serialNo: String(row.SerialNo || "").trim(),
      location: String(row.Location || "").trim(),
      status: String(row.Status || "").trim(),
    }));

    const peripheralDetails = (Array.isArray(peripheralRows) ? peripheralRows : []).map((row) => ({
      assetId: String(row.AssetID || "").trim(),
      refNo: String(row.RefNo || "").trim(),
      brand: String(row.Brand || "").trim(),
      model: String(row.Model || "").trim(),
      category: String(row.Category || "").trim(),
      type: String(row.Type || "").trim(),
      interfaceType: String(row.Interface || "").trim(),
      serialNo: String(row.SerialNo || "").trim(),
      warranty: String(row.Warranty || "").trim(),
      status: String(row.Status || "").trim(),
    }));

    return Response.json({
      success: true,
      empId,
      details,
      computerDetails,
      monitorDetails,
      peripheralDetails,
    });
  } catch (error) {
    if (
      error?.digest === "HANGING_PROMISE_REJECTION" ||
      error?.digest === "NEXT_PRERENDER_INTERRUPTED"
    ) {
      throw error;
    }
    console.error("GET /api/it/users/ip-details error:", error);
    return Response.json(
      { success: false, message: "Unable to load IP address details" },
      { status: 500 }
    );
  }
}
