import { Request, Response, NextFunction } from "express";
import * as userService from "../services/user.service.js";
import type * as types from "../types/user.types.js";

export const createUser = async (
  req: Request<{}, {}, types.createUserSchema>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name, email, password } = req.body;

    await userService.createUser(name, email, password);

    return res.status(201).json({
      message: "User created successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const uploadUserResume = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "File is required",
      });
    }
    const { mimetype, originalname, buffer } = req.file;
    const resume = await userService.uploadUserResume(
      mimetype,
      originalname,
      buffer,
      req.user!.id,
    );

    return res.status(201).json({
      message: "Resume uploaded successfully",
      resumeId: resume.id,
    });
  } catch (error) {
    next(error);
  }
};



export const getUserOrganizations = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const organizations = await userService.getUserOrganizations(req.user!.id);

    return res.status(200).json({
      organizations
    });
  } catch (error) {
    next(error);
  }
};




export const getDashboardData = async(req: Request,
  res: Response,
  next: NextFunction
)=>{
try {
  const userId = req.user!.id;


const dashboardData = await userService.getDashboardData(userId);

return res.status(200).json({
  data:dashboardData
})

} catch (error) {
  next(error)
}

}


export const getUserResume = async(req: Request,
  res: Response,
  next: NextFunction
)=>{
try {
  const id = req.user!.id;

const resume = await userService.getUserResume(id);
return res.status(200).json({
  resume
})
} catch (error) {
  next(error)
}


}



export const switchContext = async(
   req: Request<{}, {}, types.switchContextSchema>,
  res: Response,
  next: NextFunction,
)=>{
  try {
    let context:string;
    const {tenantId} = req.body;
    const userId = req.user!.id;

    if(!tenantId)
    {
    await userService.switchContext(userId);
    context="switched to personal"
    }
    else{
     await userService.switchContext(userId,tenantId);
    context="organization switched"
    }
 
    return res.status(200).json({
      message:`${context}`
    })
  } catch (error) {
    next(error);
  }
}



export const getUserDashOverview = async(
  req:Request,
  res:Response,
  next:NextFunction
)=>{
try {
  const userId = req.user!.id;
  const userEmail = req.user!.email;

const {stats,interviews,resume} = await userService.getUserDashOverview(userId,userEmail);

res.status(200).json({
  stats,
  interviews,
  resume
})
} catch (error) {
  next(error)
}
}



export const getPublicReport = async(
  req:Request<types.getPublicReportSchema>,
  res:Response,
  next:NextFunction
)=>{
  try {
    const { token } = req.params;

  const report = await userService.getPublicReport(token);
  
      return res.status(200).json({
        report
      });

  } catch (error) {
    next(error)
  }
}


export const getUserInvitations = async(
  req:Request,
  res:Response,
  next:NextFunction
)=>{
try {
  const email = req.user!.email;


const invitations = await userService.getUserInvitations(email);

res.status(200).json({
  invitations
})
} catch (error) {
  next(error)
}
}


export const getUserInvitation = async(
  req:Request<types.getUserInvitationSchema>,
  res:Response,
  next:NextFunction
)=>{
try {
  const { token } = req.params;

const invitation = await userService.getUserInvitation(token);

res.status(200).json({
  invitation
})
} catch (error) {
  next(error)
}
}

export const readUserNotification = async(
  req:Request<{}, {}, types.readUserNotificationSchema>,
  res:Response,
  next:NextFunction
)=>{
try {
  const {notificationIds} = req.body;
  const userId = req.user!.id;
  const tenantId = req.user!.tenantId ?? null;
  const membershipCreatedAt = req.user!.membershipCreatedAt ?? undefined;


  await userService.readUserNotification(userId,notificationIds,tenantId,membershipCreatedAt);

res.status(200).json({
  message:"success"
})
} catch (error) {
  next(error)
}
}

export const getUserNotifications = async(
  req:Request,
  res:Response,
  next:NextFunction
)=>{
try {
  const tenantId = req.user!.tenantId!;
  const userId = req.user!.id;
  const membershipCreatedAt = req.user!.membershipCreatedAt ?? undefined;

const notifications = await userService.getUserNotifications(userId,tenantId,membershipCreatedAt);

res.status(200).json({
  notifications
})
} catch (error) {
  next(error)
}
}